// Dialogue portraits of the named people (256 px webp in portraits/). The dialogue box shows the one whose name opens its title;
// titles that name no one (a shop page, the board, a hero) show none. No DOM here.
export const people = {cheng:'澄',hoen:'禾恩',yue:'岳',xi:'汐',rui:'芮',daiheng:'岱衡',qianxu:'芊緒',geyun:'葛芸',tangli:'棠梨',shuo:'燈匠朔',ling:'縫帆人苓',cen:'守燈人岑'};
// Other names the same people go by in titles: their shop or a title before the name.
const aliases = {'回鉚鐵鋪':'daiheng','折帆裁縫舖':'qianxu','藥師棠梨':'tangli','朔':'shuo','苓':'ling','岑':'cen'};
const names = Object.entries({...Object.fromEntries(Object.entries(people).map(([id,n]) => [n,id])),...aliases}).sort((a,b) => b[0].length-a[0].length);
// Expressions drawn so far besides the calm face (portraits/<id>_<mood>.webp). A line's `mood` falls back to calm when it is not here.
export const moods = ['smile','worry'];
export const drawn = Object.fromEntries(Object.keys(people).map(id => [id,[...moods]]));
// The portrait file for a dialogue title and a mood ('calm' or absent: the calm face), or null.
export function portraitOf(title = '', mood = 'calm') {
  const head = String(title).split(/[｜：:（(\s]/)[0];
  const hit = names.find(([n]) => head === n) ?? names.find(([n]) => n.length > 1 && head.endsWith(n));
  if (!hit) return null;
  return 'portraits/'+hit[1]+(drawn[hit[1]]?.includes(mood) ? '_'+mood : '')+'.webp';
}
