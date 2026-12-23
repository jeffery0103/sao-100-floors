// When Xi stands at the end of the harbour pier, and what she says. No Three.js and no DOM here.
export const spot = {center:[-436.05,-1.6],yaw:.12,radius:.3}; // map metres, looking out over the lake in the west

// THE condition for meeting her. The main line has no ending yet: both clues of the harbour and Hoen's route map are the
// furthest record the save can hold today. When the old sluice and the last duel are saved, ask for that record here instead.
export const mainLineDone = quest => quest.done() && quest.done2();

const open = hours => hours >= 19 && hours < 21; // JST
const near = {load:80,free:95,clear:1.2,look:4,talk:2.6};

// What she does next. `state` is away, loading, waiting (loaded, unseen), here or leaving.
export function nextState(state, {done,hours,distance,talking = false}) {
  const wanted = done && open(hours);
  if (state === 'away') return wanted && distance < near.load ? 'loading' : 'away';
  if (distance > near.free) return 'away';
  if (state === 'here') return wanted || talking ? 'here' : 'leaving';
  if (state === 'leaving') return 'leaving';
  if (!wanted) return 'away';
  // Nobody may be standing on the boards she steps onto.
  return state === 'waiting' && distance > near.clear ? 'here' : state;
}

export const notices = distance => distance < near.look;
export const hears = distance => distance < near.talk;

export const meeting = {title:'汐',chart:false,
  text:'「小心腳邊，晚上的木板很滑。」\n'
    +'「我叫汐，住在湖上的燈塔。天黑以後，我來這裡點燈，讓船找得到碼頭。」\n'
    +'「你走過來的時候，先看了我的劍。以前在決鬥小島，大家也是先看這裡。」\n'
    +'「今晚我只想看看水。等你哪天想比一場，再到這裡找我。」',
  note:'她的劍一直垂在手邊，沒有收起來。'};
