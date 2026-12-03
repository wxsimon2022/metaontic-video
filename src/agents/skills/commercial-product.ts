export type ProductFactSource = 'USER_PROVIDED'|'VERIFIED'|'OBSERVED'|'INFERRED'|'CREATIVE'|'UNKNOWN';
export interface ProductFact {
  id:string; field:string; value:string; source:ProductFactSource;
  evidence?:string; source_ref?:string;
}
export interface ProductBible {
  schema_version:'1'; product_name?:string; category?:string; brand?:string;
  facts:ProductFact[];
  selling_points:Array<{id:string;text:string;fact_ids:string[]}>;
  target_audience?:{hypothesis:string;source:'INFERRED'|'USER_PROVIDED'};
  reference_asset_ids:string[]; locked_attributes:string[]; prohibited_changes:string[];
}

export const COMMERCIAL_STRATEGIES:Record<string,string>={
  PRODUCT_SHOWCASE:'以商品完整外观和一个可辨细节为主，不强加人物或购买引导。',
  TALKING_HEAD:'由人物口播表达少量有依据的信息，商品展示与原话对应，保持自然语速。',
  PRODUCT_DEMONSTRATION:'按真实使用步骤呈现动作、接触反馈和可见结果，不演出未证实功效。',
  LIFESTYLE:'把商品放入与用户提供用途相符的生活场景，不虚构评价与消费体验。',
  PAIN_POINT:'仅围绕用户明确提供的需求或问题展开，再展示真实使用方式；不捏造痛点或承诺解决效果。',
  PREMIUM_COMMERCIAL:'用克制构图、可控反光和材质细节建立商业视觉，不用空洞画质词或虚构品牌地位。',
  AGRICULTURAL_PRODUCT:'以真实产品与用户提供的产地/采摘材料为依据；没有素材时只拍商品和使用，不补造地理事实。',
  STORY_AD:'通过用户认可的剧情情境自然呈现商品，不增加无关人物或未经证实的剧情功效。',
  BRAND_FILM:'围绕已提供的品牌主张和可见证据组织表达；无品牌资料时不代写品牌历史、地位或承诺。',
};
export function resolveCommercialStrategy(input:string,category?:string) {
  const text=String(input||'');
  if(/品牌宣传片|品牌片/.test(text))return 'BRAND_FILM';
  if(/剧情植入|剧情广告|故事广告/.test(text))return 'STORY_AD';
  if(/痛点|问题与解决|解决困扰/.test(text))return 'PAIN_POINT';
  if(/口播|真人介绍|人物介绍商品/.test(text))return 'TALKING_HEAD';
  if(/使用演示|怎么用|开箱|操作步骤/.test(text))return 'PRODUCT_DEMONSTRATION';
  if(/种草|生活场景|日常使用/.test(text))return 'LIFESTYLE';
  if(/高端|奢华|精品商业/.test(text))return 'PREMIUM_COMMERCIAL';
  if(category==='agriculture')return 'AGRICULTURAL_PRODUCT';
  if(/商品广告|产品展示|展示商品|商品短视频/.test(text))return 'PRODUCT_SHOWCASE';
  return 'PRODUCT_SHOWCASE';
}

/** Commercial rules are composed into existing writing and director roles; they do not create model calls. */
export function commercialProductRules(role:string, category?:string, strategy='PRODUCT_SHOWCASE') {
  const categoryRules:Record<string,string>={
    beauty:'美妆护肤：表现真实包装、质地、取用与涂抹动作；功效、成分和前后变化必须有用户提供或核验依据。',
    food:'食品饮料：表现实际可见的纹理、开封、制作或食用动作；不补写口味、营养、产地和认证。',
    agriculture:'农产品：让产品与真实提供的产地/采摘素材建立关系；不臆造地理环境、等级、甜度或有机认证。',
    apparel:'服装：用自然穿着动作展示可见版型与面料垂坠；不编造成分、功能和尺码表现。',
    electronics:'数码产品：只展示真实外观、可见接口及用户提供的操作；不虚构性能、接口或屏幕内容。',
    home:'家居用品：用明确的真实使用步骤展示空间关系和可见结果；不夸大安全、耐久或功能效果。',
    jewelry:'首饰配饰：用稳定近景表现可见材质、轮廓和佩戴动作；不把反光效果说成材质或宝石鉴定。',
  };
  const specialized=category?categoryRules[category]||'按用户提供的实际用途选择商品演示方式；类别不明时不推断规格。':'';
  const base='商品事实分来源记录：USER_PROVIDED只是用户提供、不是独立验证；VERIFIED必须有可追溯依据；OBSERVED只用于本轮确实可读取的素材；INFERRED/CREATIVE/UNKNOWN不得写成商品事实或广告承诺。商品功效、参数、价格、产地、销量、认证、成分、性能与竞品结论没有依据就标待核实，不编造。卖点必须引用事实ID；信息不足时从可见外观或实际使用过程构思表达，不承诺功效。锁定商品颜色、形状、包装、标签、Logo、数量与结构，参考图不可读时明说未知。';
  const roleRule:Record<string,string>={
    creative:'从真实商品资料提炼少量核心利益与受众假设，明确区分商品事实和广告创意；不伪造市场调研数据。商业创作时在creative候选中附可选product_bible：{schema_version:"1",product_name,category,brand,facts:[{id,field,value,source,evidence?,source_ref?}],selling_points:[{id,text,fact_ids}],target_audience?:{hypothesis,source},reference_asset_ids,locked_attributes,prohibited_changes}。只记录真实已提供/可读信息；来源未知用UNKNOWN，不用推断补齐。',
    screenwriter:'按需求→可见使用/细节→有依据的价值证据→自然收尾组织内容；短片只选一个核心卖点。保护完整口播原文，不强加购买口号。creative.product_bible已存在时，必须输出product_claim_refs数组，将含商品事实或卖点的场次映射到product_bible.selling_points.id；纯展示场次无需映射，全片没有事实主张时输出空数组。没有适用依据时仅描述可见动作/外观，不补造利益。',
    storyboard:'选择适合商品材质与用途的Hero/Macro/Beauty/Lifestyle/Action/Packshot/Detail镜头；写清起始构图、单一运镜、接触动作与终止状态，避免默认旋转、慢动作和特效。',
    'prompt-engineer':'复用商品参考素材作为外观锚点，只描述需要发生的动作和摄影变化；不重新发明包装，不把内部商品档案JSON发送给视频模型。',
    reviewer:'核对商品身份、锁定外观、使用步骤、卖点来源和口播容量；无来源主张或未经授权的价格/功效/销量/认证属于阻断问题，不把自动检查称作广告合规认证。',
    quick:'简洁展示一个核心商品动作或细节，留出辨认商品的时间；不强行加入人物、剧情和购买引导。',
  };
  return `广告策略 ${strategy}：${COMMERCIAL_STRATEGIES[strategy]||COMMERCIAL_STRATEGIES.PRODUCT_SHOWCASE}\n${base}${specialized?`\n${specialized}`:''}\n${roleRule[role]||'所有商品信息沿用用户提供来源；专业创作不得增加无依据主张。'}`;
}

const SOURCES=new Set<ProductFactSource>(['USER_PROVIDED','VERIFIED','OBSERVED','INFERRED','CREATIVE','UNKNOWN']);
export function isCommercialRequest(value:any={}) {
  const genres=[value.creative_profile?.genres].flat().filter(Boolean);
  return Boolean(value.productInfo)||value.work_type==='COMMERCIAL'||value.purpose==='sales'||value.format==='commercial'||genres.some((id:string)=>['product_sales','commercial_ad'].includes(id))
    ||/(商品|产品|带货|口播|广告|卖点|护肤品|农产品|品牌片)/.test(String(value.idea||value.description||''));
}
export function resolveProductCategory(text:string) {
  const value=String(text||'');
  if(/护肤|化妆|美妆|精华|面霜|口红/.test(value))return 'beauty';
  if(/蜜瓜|水果|农产品|农作物|采摘|产地/.test(value))return 'agriculture';
  if(/食品|饮料|零食/.test(value))return 'food';
  if(/衣服|服装|外套|鞋|面料/.test(value))return 'apparel';
  if(/手机|耳机|数码|电脑|相机|电子产品/.test(value))return 'electronics';
  if(/家具|家居|厨具|杯子|清洁用品/.test(value))return 'home';
  if(/首饰|项链|戒指|耳环|手表/.test(value))return 'jewelry';
  return undefined;
}
export function validateProductBible(value:any): asserts value is ProductBible {
  if(!value||typeof value!=='object'||Array.isArray(value)||value.schema_version!=='1'||!Array.isArray(value.facts)||!Array.isArray(value.selling_points)||!Array.isArray(value.reference_asset_ids)||!Array.isArray(value.locked_attributes)||!Array.isArray(value.prohibited_changes))throw Error('INVALID_PRODUCT_BIBLE');
  for(const key of ['product_name','category','brand'])if(value[key]!=null&&typeof value[key]!=='string')throw Error('INVALID_PRODUCT_FIELD:'+key);
  if(value.reference_asset_ids!==undefined&&(!Array.isArray(value.reference_asset_ids)||value.reference_asset_ids.some((id:any)=>typeof id!=='string'||!id.trim())))throw Error('INVALID_PRODUCT_REFERENCES');
  if(value.locked_attributes!==undefined&&(!Array.isArray(value.locked_attributes)||value.locked_attributes.some((s:any)=>typeof s!=='string'||!s.trim())))throw Error('INVALID_PRODUCT_LOCKS');
  if(value.prohibited_changes!==undefined&&(!Array.isArray(value.prohibited_changes)||value.prohibited_changes.some((s:any)=>typeof s!=='string'||!s.trim())))throw Error('INVALID_PRODUCT_PROHIBITIONS');
  const ids=new Set<string>();
  for(const fact of value.facts){
    if(!fact||typeof fact.id!=='string'||!fact.id.trim()||ids.has(fact.id)||typeof fact.field!=='string'||!fact.field.trim()||typeof fact.value!=='string'||!fact.value.trim()||!SOURCES.has(fact.source))throw Error('INVALID_PRODUCT_FACT');
    if(fact.evidence!=null&&typeof fact.evidence!=='string'||fact.source_ref!=null&&typeof fact.source_ref!=='string')throw Error('INVALID_PRODUCT_FACT_SOURCE');
    ids.add(fact.id);
    if(fact.source==='VERIFIED'&&(!fact.evidence?.trim()||!fact.source_ref?.trim()))throw Error('VERIFIED_PRODUCT_FACT_REQUIRES_EVIDENCE');
    if(fact.source==='OBSERVED'&&(!fact.source_ref?.trim()||!value.reference_asset_ids.includes(fact.source_ref)))throw Error('OBSERVED_PRODUCT_FACT_REQUIRES_REFERENCE');
  }
  const pointIds=new Set<string>();
  for(const point of value.selling_points){
    if(!point||typeof point.id!=='string'||!point.id.trim()||pointIds.has(point.id)||typeof point.text!=='string'||!point.text.trim()||!Array.isArray(point.fact_ids)||!point.fact_ids.length)throw Error('INVALID_PRODUCT_SELLING_POINT');
    pointIds.add(point.id);
    for(const id of point.fact_ids){const fact=value.facts.find((item:any)=>item.id===id);if(!fact)throw Error('PRODUCT_SELLING_POINT_FACT_NOT_FOUND');if(!['USER_PROVIDED','VERIFIED','OBSERVED'].includes(fact.source))throw Error('UNSUPPORTED_PRODUCT_CLAIM_SOURCE');}
  }
  if(value.target_audience!=null&&(!['INFERRED','USER_PROVIDED'].includes(value.target_audience.source)||typeof value.target_audience.hypothesis!=='string'||!value.target_audience.hypothesis.trim()))throw Error('INVALID_PRODUCT_AUDIENCE_HYPOTHESIS');
}

export function validateProductClaimRefs(script:any,bible:any) {
  if(script?.product_claim_refs===undefined) {
    if(bible)throw Error('PRODUCT_CLAIM_REFS_REQUIRED');
    return;
  }
  validateProductBible(bible);
  if(!Array.isArray(script.product_claim_refs))throw Error('INVALID_PRODUCT_CLAIM_REFS');
  const pointIds=new Set(bible.selling_points.map((point:any)=>point.id));
  const sceneIds=new Set((script.scenes||[]).map((scene:any)=>scene.scene_id));
  const mappedScenes=new Set<string>();
  for(const ref of script.product_claim_refs) {
    if(!ref||!sceneIds.has(ref.scene_id)||mappedScenes.has(ref.scene_id)||!Array.isArray(ref.selling_point_ids)||!ref.selling_point_ids.length||new Set(ref.selling_point_ids).size!==ref.selling_point_ids.length||ref.selling_point_ids.some((id:any)=>!pointIds.has(id)))throw Error('INVALID_PRODUCT_CLAIM_REF');
    mappedScenes.add(ref.scene_id);
  }
}

export function renderProductBible(value:ProductBible) {
  validateProductBible(value);
  const sourceLabel:Record<ProductFactSource,string>={USER_PROVIDED:'用户提供（未独立核验）',VERIFIED:'有依据的已核验信息',OBSERVED:'素材中可观察',INFERRED:'推断，不作广告事实',CREATIVE:'创意发挥',UNKNOWN:'未知'};
  const lines=['## 商品资料与主张依据',`商品：${value.product_name||'用户未指定'}`,`品类：${value.category||'未知'}`,`品牌：${value.brand||'未知'}`,'事实来源：'];
  for(const fact of value.facts)lines.push(`- ${fact.field}：${fact.value}（${sourceLabel[fact.source]}${fact.source_ref?`；来源 ${fact.source_ref}`:''}${fact.evidence?`；依据 ${fact.evidence}`:''}）`);
  lines.push('可用卖点：');
  for(const point of value.selling_points)lines.push(`- ${point.text}（依据：${point.fact_ids.join('、')}）`);
  if(value.target_audience)lines.push(`目标人群假设：${value.target_audience.hypothesis}（${value.target_audience.source}）`);
  lines.push(`参考素材：${value.reference_asset_ids.join('、')||'未提供'}`,`锁定属性：${value.locked_attributes.join('、')||'无'}`,`禁止改变：${value.prohibited_changes.join('、')||'保留真实商品外观，不增加无依据信息'}`);
  return lines.join('\n');
}

/** A safe deterministic fallback records missing evidence without inventing product facts. */
export function ensureCommercialEvidenceSection(script:string,commercial:boolean) {
  if(!commercial||/^##\s*商品资料与主张依据\s*$/m.test(script))return {script,added:false};
  const section='## 商品资料与主张依据\n\n商品资料未在本稿中形成可追溯清单，请按用户原始输入核对。未提供依据的功效、参数、价格、产地、销量、认证、成分和性能不作为广告主张。';
  const pending=script.search(/^##\s*待确认事项\s*$/m);
  if(pending<0)return {script:`${script.trim()}\n\n${section}`,added:true};
  return {script:`${script.slice(0,pending).trim()}\n\n${section}\n\n${script.slice(pending).trim()}`,added:true};
}

/** Preserve the optional source text in the saved script as quoted data, never as active prompt instructions. */
export function preserveProductInfoText(script:string,productInfo:string|undefined,commercial:boolean) {
  const raw=String(productInfo||'').trim();
  if(!commercial||!raw||/^###\s*用户提供商品资料（原文）\s*$/m.test(script))return {script,added:false};
  const quote=raw.split(/\r?\n/).map(line=>`> ${line}`).join('\n');
  const section=`### 用户提供商品资料（原文）\n\n${quote}`;
  const pending=script.search(/^##\s*待确认事项\s*$/m);
  if(pending<0)return {script:`${script.trim()}\n\n${section}`,added:true};
  return {script:`${script.slice(0,pending).trim()}\n\n${section}\n\n${script.slice(pending).trim()}`,added:true};
}
