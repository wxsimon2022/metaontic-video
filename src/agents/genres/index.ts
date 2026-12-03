import shortDrama from './short-drama.js';
import comedy from './comedy.js';
import productAd from './product-ad.js';
import documentary from './documentary.js';

export const cinematicGenres: Record<string, string> = {
 DRAMA: shortDrama,
 COMEDY: comedy,
 COMMERCIAL: productAd,
 DOCUMENTARY: documentary,
 PROMOTIONAL: '先认真实地理/地点边界，按远近层次和连续运动展现尺度。采用航拍时说明起点、方向与终点；音乐跟随画面节奏，不为好看虚构地貌。',
 LIFESTYLE: '用自然手势、空间和生活声形成体验，静观察也可成立。以细节发现收束，不硬塞冲突、旁白或反转。',
};
