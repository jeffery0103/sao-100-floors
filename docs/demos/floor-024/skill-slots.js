// How many skill slots a level has (skills-design.md): 4 at the start, one more at Lv.40, 45 and 50, then one every ten levels up to 12 at Lv.100.
// The first four are the combat slots; the rest hold skills in reserve, which must be put into their combat slot before they can be used.
export const combat = 4, steps = [40,45,50,60,70,80,90,100];
export const slotCount = level => combat+steps.filter(at => level >= at).length;
export const reserveCount = level => slotCount(level)-combat;
