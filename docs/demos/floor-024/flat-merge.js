// Folds the flat-coloured parts of a model into one mesh with vertex colours: one draw (and one shadow draw) instead of one per material.
// Only for parts that differ in colour alone: no maps, the same roughness, metalness, side and opacity. Anything else is left as it is.
export function mergeFlat(T, root) {
  const key = m => [m.type,m.roughness,m.metalness,m.side,m.opacity,m.transparent,m.emissive?.getHex(),m.flatShading].join('|');
  const plain = o => o.isMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && o.material.type === 'MeshStandardMaterial'
    && !Object.values(o.material).some(v => v?.isTexture) && !o.geometry.attributes.uv && !o.geometry.attributes.color && o.geometry.attributes.normal;
  const groups = [];
  root.traverse(o => { if (o.children.some(plain)) groups.push(o); });
  let merged = 0;
  for (const parent of groups) {
    const by = new Map();
    for (const o of parent.children.filter(plain)) {
      const k = key(o.material);
      if (!by.has(k)) by.set(k,[]);
      by.get(k).push(o);
    }
    for (const list of by.values()) {
      if (list.length < 2) continue;
      let vertices = 0, indices = 0;
      for (const o of list) { vertices += o.geometry.attributes.position.count; indices += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
      const position = new Float32Array(vertices*3), normal = new Float32Array(vertices*3), color = new Float32Array(vertices*3);
      const index = new Uint32Array(indices), v = new T.Vector3(), normals = new T.Matrix3();
      let at = 0, tri = 0;
      for (const o of list) {
        o.updateMatrix();
        const g = o.geometry, p = g.attributes.position, n = g.attributes.normal, c = o.material.color;
        normals.getNormalMatrix(o.matrix);
        for (let i = 0; i < p.count; i++) {
          v.fromBufferAttribute(p,i).applyMatrix4(o.matrix).toArray(position,(at+i)*3);
          v.fromBufferAttribute(n,i).applyMatrix3(normals).normalize().toArray(normal,(at+i)*3);
          color.set([c.r,c.g,c.b],(at+i)*3);
        }
        const count = g.index ? g.index.count : p.count;
        for (let i = 0; i < count; i++) index[tri+i] = at+(g.index ? g.index.getX(i) : i);
        tri += count;
        at += p.count;
      }
      const geometry = new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(position,3));
      geometry.setAttribute('normal',new T.BufferAttribute(normal,3));
      geometry.setAttribute('color',new T.BufferAttribute(color,3));
      geometry.setIndex(new T.BufferAttribute(index,1));
      const base = list[0].material, material = base.clone();
      material.color.set(0xffffff);
      material.vertexColors = true;
      material.name = 'Flat colours';
      const mesh = new T.Mesh(geometry,material);
      mesh.name = list[0].name;
      mesh.castShadow = list[0].castShadow;
      mesh.receiveShadow = list[0].receiveShadow;
      parent.add(mesh);
      for (const o of list) parent.remove(o);
      merged += list.length-1;
    }
  }
  return merged;
}
