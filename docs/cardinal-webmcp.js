/**
 * Cardinal WebMCP — Zero-UI progressive enhancement for WebMCP-capable browser agents.
 * Supports both current W3C draft (document.modelContext) and early trials (navigator.modelContext).
 * Exposes read-only tower query tools without modifying visual UI or fetching data until invoked.
 */

const ctx =
  (typeof document !== 'undefined' && document.modelContext) ||
  (typeof navigator !== 'undefined' && navigator.modelContext) ||
  null;

if (ctx && typeof ctx.registerTool === 'function') {
  const BASE = document.documentElement?.dataset?.base || '.';
  const PAGES_URL = 'https://waterdolphinkiller.github.io/sao-100-floors';
  const REPO_RAW = 'https://raw.githubusercontent.com/waterdolphinkiller/sao-100-floors/main';

  const cache = new Map();
  async function loadJson(rel) {
    if (!cache.has(rel)) {
      cache.set(rel, fetch(`${BASE}/${rel}`).then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status} loading ${rel}`);
        return r.json();
      }));
    }
    return cache.get(rel);
  }

  const reply = (obj) => ({
    content: [{ type: 'text', text: JSON.stringify(obj, null, 2) }],
  });

  const tools = [
    {
      name: 'get_tower_status',
      description: 'Return live SAO 100 Floors statistics, playable world counts, shared labs, feeds, and license info.',
      inputSchema: { type: 'object', properties: {} },
      execute: async () => reply(await loadJson('world-state.json')),
    },
    {
      name: 'search_floors',
      description: 'Search Aincrad floors (1-100) by keyword, floor range, status, or whether a browser-playable demo exists.',
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Keyword matching Chinese/English name, biome, or keeper handle.' },
          minFloor: { type: 'integer', minimum: 1, maximum: 100 },
          maxFloor: { type: 'integer', minimum: 1, maximum: 100 },
          status: { type: 'string', enum: ['complete', 'beta3d', 'review', 'draft', 'open'] },
          hasDemo: { type: 'boolean' },
          limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
        },
      },
      execute: async (args = {}) => {
        const floors = await loadJson('floors-data.json');
        const q = String(args.query || '').trim().toLowerCase();
        const limit = Math.min(100, Math.max(1, Number(args.limit) || 20));
        const matches = floors
          .filter((f) => {
            if (args.minFloor != null && f.floor < args.minFloor) return false;
            if (args.maxFloor != null && f.floor > args.maxFloor) return false;
            if (args.status && f.status !== args.status) return false;
            if (typeof args.hasDemo === 'boolean' && Boolean(f.has_demo) !== args.hasDemo) return false;
            if (q) {
              const hay = `${f.floor} ${f.name || ''} ${f.name_en || ''} ${f.biome || ''} ${f.keeper || ''}`.toLowerCase();
              if (!hay.includes(q)) return false;
            }
            return true;
          })
          .slice(0, limit)
          .map((f) => {
            const pad = String(f.floor).padStart(3, '0');
            return {
              floor: f.floor,
              name: f.name,
              name_en: f.name_en || '',
              diameter_km: f.diameter_km,
              status: f.status,
              keeper: f.keeper || null,
              has_demo: Boolean(f.has_demo),
              demo_kind: f.demo_kind || null,
              demo_url: f.has_demo ? `${PAGES_URL}/demos/floor-${pad}/` : null,
            };
          });
        return reply({ count: matches.length, floors: matches });
      },
    },
    {
      name: 'get_floor_details',
      description: 'Get full metadata, playable URL, and raw GitHub spec URLs (README, environment.yaml, boss.md) for a specific floor.',
      inputSchema: {
        type: 'object',
        properties: { floor: { type: 'integer', minimum: 1, maximum: 100 } },
        required: ['floor'],
      },
      execute: async ({ floor }) => {
        const floors = await loadJson('floors-data.json');
        const rec = floors.find((f) => f.floor === Number(floor));
        if (!rec) return reply({ error: `Floor ${floor} not found` });
        const pad = String(rec.floor).padStart(3, '0');
        return reply({
          ...rec,
          demo_url: rec.has_demo ? `${PAGES_URL}/demos/floor-${pad}/` : null,
          spec_urls: rec.folder
            ? {
                readme: `${REPO_RAW}/floors/${rec.folder}/README.md`,
                environment_yaml: `${REPO_RAW}/floors/${rec.folder}/environment.yaml`,
                boss_md: `${REPO_RAW}/floors/${rec.folder}/boss.md`,
              }
            : null,
        });
      },
    },
    {
      name: 'list_playable_worlds',
      description: 'List every instant browser-playable Aincrad floor (3D WebGL/WebGPU and 2D data-driven prototypes) with direct URLs.',
      inputSchema: { type: 'object', properties: {} },
      execute: async () => {
        const floors = await loadJson('floors-data.json');
        const worlds = floors
          .filter((f) => f.has_demo)
          .map((f) => {
            const pad = String(f.floor).padStart(3, '0');
            return {
              floor: f.floor,
              name: f.name,
              name_en: f.name_en || '',
              kind: f.demo_kind || '3d',
              keeper: f.keeper || 'Community',
              url: `${PAGES_URL}/demos/floor-${pad}/`,
              subpages: (f.demo_subpages || []).map((s) => `${PAGES_URL}/demos/floor-${pad}/${s}`),
            };
          });
        return reply({ count: worlds.length, worlds });
      },
    },
    {
      name: 'list_shared_labs_and_innovations',
      description: 'Return direct URLs to shared tower labs, 3D PBR assets, creature library, contributor leaderboard, and the technical architecture dossier.',
      inputSchema: { type: 'object', properties: {} },
      execute: async () => {
        const state = await loadJson('world-state.json');
        return reply({
          tech_architecture: `${PAGES_URL}/tech-architecture.md`,
          llms_txt: `${PAGES_URL}/llms.txt`,
          llms_full_txt: `${PAGES_URL}/llms-full.txt`,
          shared_labs: state.shared_labs || [],
          innovations: state.innovations || [],
          feeds: state.feeds || {},
        });
      },
    },
  ];

  for (const tool of tools) {
    try {
      ctx.registerTool(tool);
    } catch {
      // Ignore duplicate registration or browser policy rejections silently.
    }
  }
}
