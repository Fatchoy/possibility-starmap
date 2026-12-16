/* 可能性 v5 · 数据：能力词典 / 行业起点包 / 组合句式
 * 三层：能力（跨行业） × 条件 × 句式 → 组合出可能
 * 数据是手工先验（2026-12），不是统计结论。 */

const DATA = (() => {
  // 能力分组
  const groups = [
    { id: 'content', name: '内容 / 表达' },
    { id: 'tech', name: '技术 / 工具' },
    { id: 'teach', name: '教学' },
    { id: 'biz', name: '生意' },
    { id: 'org', name: '组织' },
    { id: 'lang', name: '语言' },
    { id: 'gate', name: '证照 / 门槛' },
    { id: 'life', name: '生活 / 手艺' }
  ];

  // 能力词典：m=1 能当主手艺（会变成「X接单」的 X）；offer = 对外报价时的叫法
  const abilities = [
    // —— 内容 / 表达 ——
    { id: 'shoot', n: '拍摄', g: 'content', m: 1, offer: '拍摄', d: '镜头、机位、构图', first: '用手机拍一条 30 秒的成片', learn: 'B站搜「运镜 入门」', risk: ['设备成本'] },
    { id: 'edit', n: '剪辑', g: 'content', m: 1, offer: '剪辑', d: '剪映 / PR / 达芬奇', first: '把一条素材剪成 60 秒', learn: 'B站搜「剪辑 入门」', risk: ['无限改稿'] },
    { id: 'color', n: '调色', g: 'content', m: 1, offer: '调色', d: '一级 / 二级校色、风格', first: '给同一段素材做 3 个风格版本', learn: 'B站搜「达芬奇 调色」' },
    { id: 'photo', n: '摄影', g: 'content', m: 1, offer: '摄影', d: '人像 / 产品 / 活动', first: '拍一组 9 张能发圈的图', learn: 'B站搜「人像 摄影」', risk: ['修图耗时'] },
    { id: 'design', n: '设计', g: 'content', m: 1, offer: '设计', d: '海报、详情页、Logo', first: '做 3 张同主题的海报', learn: 'B站搜「平面设计 入门」' },
    { id: 'draw', n: '手绘', g: 'content', m: 1, offer: '插画', d: '手绘 / 板绘 / 草图', first: '画 5 张同一角色的不同表情', learn: 'B站搜「板绘 入门」' },
    { id: 'write', n: '写作', g: 'content', m: 1, offer: '文案', d: '脚本、文案、长文', first: '写 3 条同主题的短文案', learn: 'B站搜「文案 入门」' },
    { id: 'video3d', n: '三维', g: 'content', m: 1, offer: '三维', d: '建模 / 渲染 / 动画', first: '做一个能转一圈的产品模型', learn: 'B站搜「Blender 入门」' },
    { id: 'trans', n: '翻译', g: 'content', m: 1, offer: '翻译', d: '中英互译、本地化', first: '翻一篇 500 字的短文', learn: 'B站搜「翻译 入门」' },
    { id: 'music', n: '音乐', g: 'content', m: 1, offer: '编曲', d: '编曲 / 混音 / 配乐', first: '做一段 30 秒的 BGM', learn: 'B站搜「编曲 入门」' },
    { id: 'oncam', n: '出镜', g: 'content', m: 0, d: '镜头前说话、口播', first: '录一段 1 分钟的自我介绍', learn: 'B站搜「口播」' },
    { id: 'speak', n: '公开表达', g: 'content', m: 0, d: '演讲、分享、直播', first: '给 5 个朋友讲 10 分钟', learn: 'B站搜「当众讲话」' },

    // —— 技术 / 工具 ——
    { id: 'code', n: '编程', g: 'tech', m: 1, offer: '开发', d: '前端 / 后端 / 脚本', first: '写一个能用的小工具', learn: 'B站搜「Python 入门」', risk: ['需求变更', '返工'] },
    { id: 'data', n: '数据分析', g: 'tech', m: 1, offer: '数据', d: '指标、报表、分析', first: '把一份表格做成一张图', learn: 'B站搜「数据分析 入门」' },
    { id: 'ai', n: 'AI 工具', g: 'tech', m: 0, d: '用 AI 写、画、剪、写代码', first: '把一件重复活交给 AI 做一遍', learn: 'B站搜「AI 工具 工作流」' },
    { id: 'auto', n: '自动化', g: 'tech', m: 0, d: '脚本、批量、串流程', first: '把一个手动步骤自动化', learn: 'B站搜「自动化 工作流」' },
    { id: 'excel', n: '表格', g: 'tech', m: 0, d: 'Excel / 飞书表格', first: '做一张会自动算的表', learn: 'B站搜「Excel 教程」' },
    { id: 'drone', n: '飞行操控', g: 'tech', m: 0, d: '无人机手动 / 姿态飞行', first: '在空旷处飞 30 小时', learn: 'B站搜「无人机 飞行 教程」', risk: ['炸机'] },
    { id: 'aerial', n: '航拍', g: 'tech', m: 1, offer: '航拍', d: '航拍运镜、构图', first: '剪一条 30 秒的航拍集锦', learn: 'B站搜「航拍 教程」', risk: ['空域审批', '炸机维修', '设备折旧'] },
    { id: 'route', n: '航线规划', g: 'tech', m: 0, d: '航线、测绘、巡检飞行', first: '画一条自动航线飞一次', learn: 'B站搜「无人机 航线」' },

    // —— 教学 ——
    { id: 'teach', n: '讲课', g: 'teach', m: 1, offer: '辅导', d: '课堂讲解、带学生', first: '给 3 个人讲一节课', learn: 'B站搜「试讲」', risk: ['备课耗时', '续费口碑'] },
    { id: 'tutor', n: '一对一', g: 'teach', m: 1, offer: '家教', d: '一对一辅导、提分', first: '带一个学生上 2 次课', learn: 'B站搜「家教 教程」' },
    { id: 'lesson', n: '课程设计', g: 'teach', m: 0, d: '大纲、教案、作业设计', first: '写一份 4 节课的大纲', learn: 'B站搜「课程设计」' },
    { id: 'ppt', n: '课件', g: 'teach', m: 0, d: 'PPT / 讲义制作', first: '做 10 页能讲 20 分钟的课件', learn: 'B站搜「PPT 教程」' },
    { id: 'class', n: '班级管理', g: 'teach', m: 0, d: '课堂秩序、班级运营', first: '定一份你班的规矩', learn: 'B站搜「班级管理」' },

    // —— 生意 ——
    { id: 'sell', n: '谈客户', g: 'biz', m: 0, d: '找客户、谈需求、成交', first: '给 3 个陌生人介绍你能做什么', learn: 'B站搜「谈客户 话术」' },
    { id: 'price', n: '报价', g: 'biz', m: 0, d: '算成本、报价、砍价', first: '给一单算好成本再报价', learn: 'B站搜「报价 技巧」' },
    { id: 'ops', n: '社群运营', g: 'biz', m: 0, d: '群、私域、用户维护', first: '建一个 20 人的群试试', learn: 'B站搜「私域运营」' },
    { id: 'brand', n: '个人品牌', g: 'biz', m: 0, d: '让人记住你是谁', first: '写一版一句话自我介绍', learn: 'B站搜「个人品牌」' },
    { id: 'shop', n: '电商开店', g: 'biz', m: 0, d: '开店、上架、发货、售后', first: '上架 1 个商品', learn: 'B站搜「电商 开店」' },
    { id: 'finance', n: '记账', g: 'biz', m: 0, d: '收入支出、现金流', first: '记一个月账', learn: 'B站搜「个人记账」' },
    { id: 'tax', n: '税务', g: 'biz', m: 0, d: '发票、报税、个体户', first: '查一下个体户怎么报税', learn: 'B站搜「个体户 报税」' },
    { id: 'contract', n: '合同', g: 'biz', m: 0, d: '合同、定金、版权', first: '找一份行业合同模板看一遍', learn: 'B站搜「合同 避坑」' },
    { id: 'mkt', n: '推广投放', g: 'biz', m: 0, d: '投放、引流、转化', first: '花 100 块试一次投放', learn: 'B站搜「投放 入门」' },

    // —— 组织 ——
    { id: 'pm', n: '项目管理', g: 'org', m: 0, d: '拆任务、排期、交付', first: '把一个小项目拆成 10 个小任务', learn: 'B站搜「项目管理」' },
    { id: 'lead', n: '带团队', g: 'org', m: 0, d: '招人、分工、带人', first: '找 1 个人一起接一单', learn: 'B站搜「带团队」' },
    { id: 'sop', n: '流程', g: 'org', m: 0, d: 'SOP、模板、可复制', first: '把一件常做的事写成步骤', learn: 'B站搜「SOP」' },

    // —— 语言 ——
    { id: 'en', n: '英语', g: 'lang', m: 0, d: '读写、沟通、接海外单', first: '用英文写一份自我介绍', learn: 'B站搜「商务英语」' },

    // —— 证照 / 门槛 ——
    { id: 'airspace', n: '空域申请', g: 'gate', m: 0, d: '空域报备、飞行申请', first: '查一次你所在城市的空域规定', learn: '搜「无人机 空域 申请」' },
    { id: 'lic-drone', n: '无人机执照', g: 'gate', m: 0, d: 'CAAC 无人机驾驶执照', first: '查当地培训班的报名条件', learn: '搜「CAAC 无人机执照 报名」' },
    { id: 'lic-teach', n: '教师资格证', g: 'gate', m: 0, d: '教师上岗的硬门槛', first: '查当地报名时间', learn: '搜「教师资格证 报名」' },

    // —— 生活 / 手艺 ——
    { id: 'cook', n: '做饭', g: 'life', m: 1, offer: '私房菜', d: '家常菜、私房菜、团餐', first: '做一桌 4 菜 1 汤拍下来', learn: 'B站搜「家常菜」' },
    { id: 'handwork', n: '手工', g: 'life', m: 1, offer: '手作', d: '木工、编织、模型、DIY', first: '做 3 件同款的小物', learn: 'B站搜「手工 教程」' },
    { id: 'repair', n: '维修', g: 'life', m: 1, offer: '维修', d: '家电、手机、电脑', first: '修好一件坏的东西', learn: 'B站搜「维修 教程」' },
    { id: 'care', n: '照护', g: 'life', m: 1, offer: '照护', d: '带娃、老人照护、陪诊', first: '帮一个熟人照看半天', learn: 'B站搜「照护 教程」' },
    { id: 'fit', n: '健身', g: 'life', m: 1, offer: '私教', d: '训练计划、动作指导', first: '帮 1 个朋友做 4 周训练计划', learn: 'B站搜「健身 入门」' }
  ];

  // 行业起点包：只负责预填，不限制你
  const packs = [
    { id: 'drone', name: '航拍飞手', blurb: '无人机 / 航拍', start: { aerial: 2, drone: 2, route: 1, edit: 1, airspace: 1, 'lic-drone': 1 } },
    { id: 'photo', name: '摄影师', blurb: '人像 / 活动', start: { photo: 2, shoot: 1, edit: 1, color: 1 } },
    { id: 'edit', name: '剪辑师', blurb: '短视频 / 片子', start: { edit: 2, shoot: 1, color: 1, design: 1 } },
    { id: 'teacher', name: '教师', blurb: '学校 / 教培', start: { teach: 2, tutor: 1, lesson: 1, ppt: 1, class: 1, 'lic-teach': 1, speak: 1 } },
    { id: 'coder', name: '程序员', blurb: '开发 / 工程', start: { code: 2, data: 1, ai: 1, auto: 1, excel: 1 } }
  ];

  // 组合句式：主能力 × 变现方式 × 市场
  const modes = [
    { id: 'gig', label: '接单', suffix: '接单', mlv: 2, boosts: ['sell', 'price'],
      what: '把 {offer} 直接卖给客户，按单收钱。',
      income: '按单 / 按天结算，旱涝不均',
      risks: ['客户压价', '回款拖延', '淡季'] },
    { id: 'content', label: '内容', suffix: '内容号', mlv: 1, boosts: ['oncam', 'write', 'edit'],
      what: '把 {offer} 的过程做成内容，靠流量和商单。',
      income: '流量分成 + 商单，起号期收入接近 0',
      risks: ['起号慢', '平台规则', '更新压力'] },
    { id: 'course', label: '开课', suffix: '课', mlv: 2, boosts: ['lesson', 'ppt', 'teach'],
      what: '把 {offer} 的经验做成课、训练营或付费群。',
      income: '录一次课、卖很多次；靠信任',
      risks: ['卖不动', '退费口碑', '被盗录'] },
    { id: 'asset', label: '模板', suffix: '模板', mlv: 2, boosts: ['design', 'ai', 'auto'],
      what: '把 {offer} 的做法做成模板、预设或素材包。',
      income: '做一次卖多次，平台抽成',
      risks: ['同质化', '被搬运', '低价竞争'] },
    { id: 'consult', label: '顾问', suffix: '顾问', mlv: 3, boosts: ['speak', 'pm', 'contract'],
      what: '用 {offer} 的经验给团队或公司做顾问。',
      income: '按小时 / 项目计费，吃口碑',
      risks: ['交付非标', '责任风险', '靠人脉'] },
    { id: 'oversea', label: '出海', suffix: '出海', mlv: 2, boosts: ['en'],
      what: '通过海外平台，把 {offer} 卖出国境。',
      income: '客单价更高，但收款、语言是门槛',
      risks: ['语言', '收款', '时区'] },
    { id: 'studio', label: '工作室', suffix: '工作室', mlv: 3, boosts: ['lead', 'pm', 'brand'],
      what: '把 {offer} 做成一个小工作室，带人做。',
      income: '团队产能，但先得养得起人',
      risks: ['发工资', '管理成本', '订单不稳'] }
  ];

  // 条件
  const conditions = {
    time: { label: '每周可投入', opts: [{ id: 'low', n: '≤5h' }, { id: 'mid', n: '5–20h' }, { id: 'high', n: '20h+' }] },
    money: { label: '启动资金', opts: [{ id: '0', n: '0 元' }, { id: 'low', n: '≤1 万' }, { id: 'high', n: '1 万+' }] },
    market: { label: '做哪的市场', opts: [{ id: 'local', n: '本地' }, { id: 'cn', n: '国内' }, { id: 'abroad', n: '海外' }] },
    face: { label: '愿不愿意出镜', opts: [{ id: 'yes', n: '愿意' }, { id: 'no', n: '不想露脸' }] }
  };

  // 借：缺某个能力时，哪些别的能力能顶一部分
  const borrow = {
    oncam: ['speak'], speak: ['oncam', 'teach'], write: ['trans'], trans: ['en'], en: ['trans'],
    design: ['draw'], draw: ['design'], color: ['edit'], edit: ['color'],
    ai: ['auto', 'code'], auto: ['code', 'ai', 'excel'], excel: ['data'], data: ['excel'],
    sell: ['ops', 'brand', 'mkt'], price: ['finance', 'tax'], ops: ['brand', 'mkt'], brand: ['ops'], mkt: ['ops', 'brand'], shop: ['mkt'],
    finance: ['price', 'tax'], tax: ['finance'], contract: ['tax', 'finance'],
    pm: ['sop', 'lead'], lead: ['pm'], sop: ['pm'],
    lesson: ['ppt', 'teach'], ppt: ['design', 'lesson'], class: ['teach'], teach: ['speak'], tutor: ['teach'],
    drone: ['aerial'], aerial: ['drone'], route: ['drone', 'aerial'], airspace: ['lic-drone'], 'lic-drone': ['airspace'], 'lic-teach': ['teach'],
    photo: ['shoot'], shoot: ['photo'], video3d: ['draw', 'design'], music: ['edit']
  };

  const AB = {};
  abilities.forEach(a => { AB[a.id] = a; });

  return { groups, abilities, AB, packs, modes, conditions, borrow };
})();
