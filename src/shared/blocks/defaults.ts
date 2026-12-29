/**
 * Tonalis Press — Realistic Reusable Default Content Generators
 * Generates clean, neutral Chinese starter blocks for all 10 extended CMS block types,
 * ready to publish or customize for any public website.
 */
import type {
  ComparisonTableBlock,
  CtaBannerBlock,
  DownloadMatrixBlock,
  FeatureGridBlock,
  GroupedFaqBlock,
  MediaShowcaseBlock,
  MetricsGridBlock,
  PricingTableBlock,
  StepsFlowBlock,
  TestimonialsBlock,
} from "../types";
import type { ExtendedBlockType } from "./catalog";

export type ExtendedPageBlock =
  | MetricsGridBlock
  | FeatureGridBlock
  | StepsFlowBlock
  | TestimonialsBlock
  | PricingTableBlock
  | MediaShowcaseBlock
  | DownloadMatrixBlock
  | CtaBannerBlock
  | ComparisonTableBlock
  | GroupedFaqBlock;

function makeId(prefix: string): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand}`;
}

export function createExtendedDefaultBlock(type: ExtendedBlockType): ExtendedPageBlock {
  const id = makeId("blk");

  switch (type) {
    case "metrics_grid":
      return {
        id,
        type: "metrics_grid",
        visible: true,
        width: "wide",
        material: "inherit",
        sectionTitle: "核心运行指标",
        sectionSubtitle: "用直观数据呈现产品稳定性与服务覆盖情况",
        columnsDesktop: 4,
        items: [
          {
            id: makeId("met"),
            visible: true,
            label: "全年服务可用率",
            value: "99.98",
            unit: "%",
            trend: "高于行业均值",
            trendDirection: "up",
            note: "过去 12 个月多区域监控实测结果",
            iconName: "shield",
            tone: "primary",
          },
          {
            id: makeId("met"),
            visible: true,
            label: "平均首屏响应",
            value: "42",
            unit: "ms",
            trend: "提速 28%",
            trendDirection: "down",
            note: "就近节点直出，减少等待时间",
            iconName: "bolt",
            tone: "surface",
          },
          {
            id: makeId("met"),
            visible: true,
            label: "累计服务团队",
            value: "1,280",
            unit: "+",
            trend: "本月新增 64",
            trendDirection: "up",
            note: "涵盖独立工作室、开源社区与成长型团队",
            iconName: "globe",
            tone: "secondary",
          },
          {
            id: makeId("met"),
            visible: true,
            label: "用户满意度",
            value: "4.9",
            unit: "/ 5",
            trend: "持续稳定",
            trendDirection: "flat",
            note: "来自最近一季度真实工单与回访反馈",
            iconName: "sparkles",
            tone: "tertiary",
          },
        ],
      };

    case "feature_grid":
      return {
        id,
        type: "feature_grid",
        visible: true,
        width: "wide",
        material: "inherit",
        sectionTitle: "核心能力亮点",
        sectionSubtitle: "围绕日常高频场景打磨，开箱即可投入使用",
        columnsDesktop: 3,
        items: [
          {
            id: makeId("feat"),
            visible: true,
            title: "即开即用，几分钟完成上手",
            description: "清晰的向导式设置与合理默认值，无需繁琐配置就能快速上线展示内容。",
            iconName: "bolt",
            iconShape: "soft-burst",
            badge: "上手快",
            tone: "primary",
          },
          {
            id: makeId("feat"),
            visible: true,
            title: "全端自适应阅读体验",
            description: "无论是宽屏显示器还是单手握持的手机，文字层级与卡片排版都保持舒适清晰。",
            iconName: "layout",
            iconShape: "cookie-8",
            badge: "多端适配",
            tone: "surface",
          },
          {
            id: makeId("feat"),
            visible: true,
            title: "数据自主掌控与随时备份",
            description: "支持完整数据导出与更新前预检，迁移、归档与灾备恢复都一目了然。",
            iconName: "shield",
            iconShape: "rounded-diamond",
            badge: "安全可靠",
            tone: "secondary",
          },
        ],
      };

    case "steps_flow":
      return {
        id,
        type: "steps_flow",
        visible: true,
        width: "wide",
        material: "inherit",
        sectionTitle: "三步开启体验",
        sectionSubtitle: "按照清晰顺序完成准备，轻松跑通整套流程",
        layout: "horizontal",
        tone: "surface",
        items: [
          {
            id: makeId("step"),
            visible: true,
            stepNumber: "01",
            title: "明确页面目标与结构",
            description: "先选定适合展示内容的页面模板，确认标题、简介和访客最关心的入口。",
            durationHint: "约 2 分钟",
            iconName: "lightbulb",
            tone: "primary",
          },
          {
            id: makeId("step"),
            visible: true,
            stepNumber: "02",
            title: "填入图文与核心数据",
            description: "按区块补充文字说明、配图与下载链接，实时核对排版和无障碍提示。",
            durationHint: "约 5 分钟",
            iconName: "edit",
            tone: "surface",
          },
          {
            id: makeId("step"),
            visible: true,
            stepNumber: "03",
            title: "检查无误后正式发布",
            description: "预览桌面端与手机端效果，确认链接可用后一键发布并分享给访客。",
            durationHint: "即时生效",
            iconName: "rocket",
            tone: "tertiary",
          },
        ],
      };

    case "testimonials":
      return {
        id,
        type: "testimonials",
        visible: true,
        width: "wide",
        material: "inherit",
        sectionTitle: "来自用户的真实反馈",
        sectionSubtitle: "看看不同团队和创作者如何在实际工作中使用",
        columnsDesktop: 2,
        items: [
          {
            id: makeId("tst"),
            visible: true,
            quote: "页面结构和视觉层级非常干净，我们只花了一个下午就把产品说明、下载中心和常见问题全部整理上线。",
            authorName: "林致远",
            authorRole: "产品负责人",
            authorOrg: "晨光工具工作室",
            avatarText: "林",
            rating: 5,
            highlight: "上线效率高",
            tone: "surface",
          },
          {
            id: makeId("tst"),
            visible: true,
            quote: "手机上浏览参数对比和安装包校验码也很顺手，访客咨询量下降了不少，自助获取资料更顺畅。",
            authorName: "周晴岚",
            authorRole: "社区维护者",
            authorOrg: "北极星开源小组",
            avatarText: "周",
            rating: 5,
            highlight: "移动端体验好",
            tone: "secondary",
          },
        ],
      };

    case "pricing_table":
      return {
        id,
        type: "pricing_table",
        visible: true,
        width: "wide",
        material: "inherit",
        sectionTitle: "选择适合你的方案",
        sectionSubtitle: "按实际使用规模灵活选择，随时可以平滑升级",
        enableBillingToggle: true,
        monthlyLabel: "按月付费",
        yearlyLabel: "按年付费",
        yearlySavingsNote: "省 20%",
        columnsDesktop: 3,
        plans: [
          {
            id: makeId("plan"),
            visible: true,
            name: "基础版",
            priceMonthly: "¥0",
            priceYearly: "¥0",
            periodLabel: "/ 月",
            description: "适合个人展示、小型项目文档与起步测试使用。",
            features: [
              "包含常用页面模块与基础主题配色",
              "支持自定义页面路由与站内搜索",
              "社区文档与公开使用指南",
            ],
            highlighted: false,
            cta: {
              label: "免费开始",
              href: "/contact",
              style: "outlined",
            },
            tone: "surface",
          },
          {
            id: makeId("plan"),
            visible: true,
            name: "专业版",
            badge: "最受欢迎",
            priceMonthly: "¥49",
            priceYearly: "¥39",
            periodLabel: "/ 月",
            description: "适合独立工作室与活跃项目，兼顾美观与高效运营。",
            features: [
              "包含基础版全部能力",
              "支持完整数据备份、迁移预检与版本回滚",
              "优先技术支持与定制化配置建议",
              "更高媒体存储额度与高速分发",
            ],
            highlighted: true,
            cta: {
              label: "选择专业版",
              href: "/contact",
              style: "filled",
            },
            tone: "primary",
          },
          {
            id: makeId("plan"),
            visible: true,
            name: "团队版",
            priceMonthly: "¥149",
            priceYearly: "¥119",
            periodLabel: "/ 月",
            description: "适合多站点协作与品牌化对外发布场景。",
            features: [
              "包含专业版全部能力",
              "支持多成员协作审核与操作日志追踪",
              "专属顾问协助迁移与上线验收",
              "按需定制品牌规范与接口集成",
            ],
            highlighted: false,
            cta: {
              label: "联系咨询",
              href: "/contact",
              style: "tonal",
            },
            tone: "surface",
          },
        ],
      };

    case "media_showcase":
      return {
        id,
        type: "media_showcase",
        visible: true,
        width: "wide",
        material: "inherit",
        sectionTitle: "界面与演示预览",
        sectionSubtitle: "点击画面可放大查看清晰细节",
        layout: "spotlight",
        tone: "surface",
        items: [
          {
            id: makeId("med"),
            visible: true,
            kind: "screenshot",
            title: "清晰直观的工作区总览",
            caption: "主次信息分区明确，常用操作集中在触手可及的位置。",
            mediaUrl: "/og/home.svg",
            mediaAlt: "工作区总览界面预览示意图",
            aspect: "16/9",
          },
          {
            id: makeId("med"),
            visible: true,
            kind: "video_cover",
            title: "3 分钟快速上手演示",
            caption: "从创建第一个页面到调整导航和配色的完整演示。",
            mediaUrl: "/og/home.svg",
            mediaAlt: "快速上手演示视频封面图",
            actionUrl: "/docs",
            durationLabel: "03:15",
            aspect: "16/9",
          },
          {
            id: makeId("med"),
            visible: true,
            kind: "diagram",
            title: "内容发布与分发流程示意",
            caption: "一次编辑即可同步输出清晰的桌面与移动端页面。",
            mediaUrl: "/og/home.svg",
            mediaAlt: "内容发布与多端展示结构示意图",
            aspect: "16/9",
          },
        ],
      };

    case "download_matrix":
      return {
        id,
        type: "download_matrix",
        visible: true,
        width: "wide",
        material: "inherit",
        sectionTitle: "多平台下载中心",
        sectionSubtitle: "请根据你的设备系统选择对应安装包，下载后可核对校验码",
        releaseNotesHref: "/changelog",
        releaseNotesLabel: "查看完整更新说明",
        tone: "surface",
        items: [
          {
            id: makeId("dl"),
            visible: true,
            platform: "macOS",
            architecture: "Apple Silicon",
            version: "v2.4.0",
            fileSize: "38.6 MB",
            checksum: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
            href: "https://example.com/downloads/app-v2.4.0-macos-arm64.dmg",
            external: true,
            iconName: "download",
            recommended: true,
            note: "适用于搭载 M 系列芯片的 Mac，支持 macOS 13 及以上版本。",
          },
          {
            id: makeId("dl"),
            visible: true,
            platform: "Windows",
            architecture: "64 位安装版",
            version: "v2.4.0",
            fileSize: "42.1 MB",
            checksum: "8f434346648f6b96df89dda901c5176b10a6d83961dd3c1ac88b59b2dc327aa4",
            href: "https://example.com/downloads/app-v2.4.0-win-x64.exe",
            external: true,
            iconName: "download",
            recommended: false,
            note: "支持 Windows 10 与 Windows 11，内含自动更新组件。",
          },
          {
            id: makeId("dl"),
            visible: true,
            platform: "Linux",
            architecture: "AppImage 通用包",
            version: "v2.4.0",
            fileSize: "35.2 MB",
            checksum: "2c26b46b68ffc68ff99b453c1d30413413422d706483bfa0f98a5e886266e7ae",
            href: "https://example.com/downloads/app-v2.4.0-linux-x86_64.AppImage",
            external: true,
            iconName: "terminal",
            recommended: false,
            note: "赋予可执行权限后即可直接运行，适配主流桌面发行版。",
          },
        ],
      };

    case "cta_banner":
      return {
        id,
        type: "cta_banner",
        visible: true,
        width: "wide",
        material: "emphasis",
        eyebrow: "立即行动",
        title: "准备好打造更清晰的内容主页了吗？",
        description: "立即查看完整示例或联系我们，获取针对你业务场景的落地建议。",
        iconName: "rocket",
        align: "center",
        tone: "primary",
        primaryCta: {
          label: "立即开始体验",
          href: "/contact",
          style: "filled",
        },
        secondaryCta: {
          label: "浏览使用文档",
          href: "/docs",
          style: "outlined",
        },
      };

    case "comparison_table":
      return {
        id,
        type: "comparison_table",
        visible: true,
        width: "wide",
        material: "inherit",
        sectionTitle: "方案规格详细对比",
        sectionSubtitle: "逐项了解不同版本在功能、容量与服务支持上的区别",
        columns: ["基础版", "专业版", "团队版"],
        highlightColumnIndex: 1,
        footnote: "所有版本均包含常规安全更新；如需特殊合规或私有部署支持，欢迎联系咨询。",
        tone: "surface",
        rows: [
          {
            id: makeId("row"),
            visible: true,
            category: "内容与发布",
            feature: "自定义页面数量",
            values: ["最多 20 页", "不限数量", "不限数量"],
          },
          {
            id: makeId("row"),
            visible: true,
            category: "内容与发布",
            feature: "自定义域名与站点地图",
            values: ["支持", "支持", "支持"],
          },
          {
            id: makeId("row"),
            visible: true,
            category: "内容与发布",
            feature: "定时发布与版本历史恢复",
            values: ["不支持", "支持", "支持"],
            note: "支持随时对比并回退至历史版本",
          },
          {
            id: makeId("row"),
            visible: true,
            category: "安全与协作",
            feature: "一键完整备份与迁移预检",
            values: ["部分支持", "支持", "支持"],
          },
          {
            id: makeId("row"),
            visible: true,
            category: "安全与协作",
            feature: "多成员权限与操作审计",
            values: ["不支持", "不支持", "支持"],
          },
        ],
      };

    case "grouped_faq":
      return {
        id,
        type: "grouped_faq",
        visible: true,
        width: "standard",
        material: "inherit",
        sectionTitle: "常见问题与帮助",
        sectionSubtitle: "按主题分类整理，也支持直接输入关键词查找",
        tone: "surface",
        showSearch: true,
        groups: [
          {
            id: makeId("grp"),
            visible: true,
            title: "快速上手",
            description: "关于首次启用、内容编辑与页面发布的常见疑问",
            iconName: "rocket",
            items: [
              {
                id: makeId("gfaq"),
                visible: true,
                question: "没有开发经验也能独立维护页面吗？",
                answer: "可以。所有内容区块都提供可视化表单和清晰的默认值，只需填写文字、上传图片即可完成发布。",
                defaultOpen: true,
              },
              {
                id: makeId("gfaq"),
                visible: true,
                question: "修改页面内容后多久会对访客生效？",
                answer: "保存并点击发布后通常在数秒内即可生效，草稿状态的内容不会提前暴露给访客。",
                defaultOpen: false,
              },
            ],
          },
          {
            id: makeId("grp"),
            visible: true,
            title: "数据与支持",
            description: "关于备份导出、更换设备与售后支持的相关说明",
            iconName: "shield",
            items: [
              {
                id: makeId("gfaq"),
                visible: true,
                question: "支持导出全部页面数据用于备份吗？",
                answer: "支持。你可以随时导出完整数据包并在导入前预览差异，确保迁移过程安全可控。",
                defaultOpen: false,
              },
              {
                id: makeId("gfaq"),
                visible: true,
                question: "遇到页面显示或配置问题该如何联系支持？",
                answer: "可以通过页脚或联系页面提交你的问题与截图，我们会在工作时间内尽快回复处理建议。",
                defaultOpen: false,
              },
            ],
          },
        ],
      };
  }
}
