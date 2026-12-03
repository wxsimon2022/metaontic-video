export const creativeProfileCases = [
  {
    id: 'rural-elders', seconds: 15, idea: '两位农村老人坐在同一张桌旁聊天；只使用两位老人，不新增人物。',
    choices: [{ styles: 'observational' }, { styles: 'sitcom' }, { styles: 'cinematic' }],
    common: { genres: 'comedy', narrative: 'linear' },
  },
  {
    id: 'skincare', seconds: 10, idea: '原包装护肤品单瓶展示，保留标签，只展示材质，不声称任何功效。',
    choices: [{ styles: 'commercial' }, { styles: 'minimalist' }, { styles: 'realistic' }],
    common: { genres: 'commercial_ad', narrative: 'product_demo' },
  },
  {
    id: 'oasis', seconds: 15, idea: '展示给定的沙漠绿洲，只表现真实地貌，不增加建筑。',
    choices: [{ styles: 'wildlife' }, { styles: 'epic' }, { styles: 'fresh' }],
    common: { genres: 'landscape_promo', narrative: 'non_narrative' },
  },
  {
    id: 'cafe-speaker', seconds: 15, idea: '一位年轻女性在咖啡厅口播：「今天我们只聊一件事。」保留原话。',
    choices: [{ styles: 'observational' }, { styles: 'commercial' }, { styles: 'cinematic' }],
    common: { genres: 'talking_head', cinematography: 'fixed', mood: 'calm' },
  },
  {
    id: 'same-reference', seconds: 15, idea: '使用同一张人物参考图，保持身份、服装与背景，演绎已选创作任务。',
    choices: [{ genres: 'dance' }, { genres: 'talking_head' }, { genres: 'short_drama' }],
    common: { styles: 'realistic' },
  },
  {
    id: 'same-short-drama', seconds: 15, idea: '两人递伞，一人等对方接稳才放手。人物、动作、地点不变。',
    choices: [{ cinematography: 'fixed' }, { cinematography: 'two_shot' }, { cinematography: 'shot_reverse_shot' }],
    common: { genres: 'short_drama', narrative: 'single_event', mood: 'warm' },
  },
];
