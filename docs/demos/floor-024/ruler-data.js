// The side quest 師傅留的第四個刻痕: floors/floor-024/quests/sluice-lock.md. Places are in map metres, numbers provisional.
// The workshop of the pontoon street is not on the map yet, so 芮 stands at the head of the pontoon bridge; the cabinet is by the wall at the top of the old sluice stairs.
export const ruler = {
  name:'橋匠芮',file:'./folk_porter.glb',center:[-11,-27],yaw:1.2,reach:2.2,label:'和橋匠芮交談',
  cabinet:{center:[-11,2996],reach:1.8,label:'查看舊水閘的工具櫃',size:[1.1,1.6,.5],yaw:0},
  secret:'4271',
  reward:{col:220,items:{wood:1,lockpick:1}},
  clues:{
    back:'木尺背面有四枚數字章：「1、2、4、7」，旁註「各用一次」。',
    left:'左鉸鏈刻著：「四起頭，七緊挨著一的左邊。」',
    right:'右鉸鏈背面還有一句：「末位只一道刻痕。」'
  },
  plan:'底圖第四格畫著一條斜線，旁邊寫著「留給雨水走」。',
  lines:{
    ask:'這把尺是師傅留給我的。大家都說第四道刻痕是我學徒時鋸歪的，我想找回舊水閘那張底圖，看看究竟是誰鋸的。',
    again:'底圖還沒找到嗎？舊水閘石階頂端靠牆有一只舊工具櫃，在那兒找找。',
    turnIn:'就是它！回頭我們一起看。',
    done:'是師傅鋸的。下次誰再笑我，我就請他站在這個桶的位置。'
  }
};
