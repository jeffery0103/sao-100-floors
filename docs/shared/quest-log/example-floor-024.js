// 範例資料：第 24 層任務板委託「鞋帶綁好再走」。
// 原創補完：委託內容取自 floors/floor-024/main-story.md 第三段任務板，步驟拆分與獎勵 ID 為示範用。
export const floor024Quests = [
  {
    floor: 24, id: 'board-shoelace', title: '鞋帶綁好再走', origin: 'original-supplement',
    steps: [
      { id: 'accept-at-board', text: '在帕納雷澤轉移門廣場的任務板抄下澄的委託' },
      { id: 'mark-nails', text: '走一趟東北步橋，把翹起的板釘圈在圖上' },
      { id: 'deliver-harbor', text: '把圖送到晨曦漁港交給澄' },
    ],
    reward: { id: 'item_f024_board_copy_shoelace', kind: 'keepsake', note: '委託抄單（紀念物，不占背包）' },
  },
];
