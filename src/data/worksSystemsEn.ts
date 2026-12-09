// 「営農の仕組み」（works-systems.ts の agri）の英語版（英語版 段3-C）。キーは works-systems.ts の key。
// 日本語の works-systems.ts は直さない。キーが足りないとき（新しい仕組みを足したとき）は、英語ページが日本語のまま出し、
// 組み立て時に警告を出す。`npm run check:en` でも「英語が無い仕組み」として一覧に出る。
export const worksSystemsEn: Record<string, { title: string; description: string }> = {
  'agri-eolica-system': {
    title: 'Greenhouse climate control system (Eolica System)',
    description:
      'An IoT system that monitors and controls temperature, ventilation, shade curtains and heating remotely from a single phone screen. Built on Raspberry Pi, ESP32 and AWS IoT, it runs around the clock on its own and even recovers automatically from failures.',
  },
  'agri-cultivation-manager': {
    title: 'Growing management app (Cultivation Manager)',
    description:
      'A web app that manages all the data from planting to harvest and shipping on a phone. Work templates expand automatically, and task management and BigQuery analysis are all in one app.',
  },
  'agri-soil-fertilizer': {
    title: 'Soil analysis and fertilizer design engine',
    description:
      "Enter soil analysis values and it automatically calculates a fertilizer prescription based on Fukushima Prefecture's fertilizer standards. In seven steps it proposes the Ca:Mg:K balance, the target pH and the choice of materials.",
  },
  'agri-new-crop-selection': {
    title: 'New crop selection and growing plan support',
    description:
      'Combines market prices, costs and how well each flower suits our climate to help decide which new flower to grow. It backs planting-plan decisions with numbers.',
  },
  'agri-planting-timeline': {
    title: 'Planting timeline and sales forecast',
    description:
      'Market unit prices are linked automatically to a Gantt-chart planting plan, showing the sales forecast for each planting and the comparison of forecast and actual results in real time.',
  },
  'agri-analysis-dashboard': {
    title: 'Growing analysis dashboard',
    description:
      'An analysis platform that shows BigQuery data on the web. It gives many views, including environment analysis by growth stage, profitability analysis, soil trends and KPIs for each planting.',
  },
  'agri-polyculture-board': {
    title: 'Side crops and perennials management (Polyculture Board)',
    description:
      'A dedicated dashboard for managing plants other than the main plantings, such as herbs, perennials and side crops, in one place. It includes a function to reschedule planting plans.',
  },
  'agri-voice-record': {
    title: 'Voice input to automatic growing records',
    description:
      'Just talk to the phone in the field, and AI interprets the work done, the materials used and the planting number, then registers them automatically in the growing management app. We aim for farm work where you never have to stop what you are doing to keep records.',
  },
  'agri-irrigation': {
    title: 'Automatic irrigation control system',
    description:
      'Field irrigation control with ESP32 and AWS IoT. The specifications, design, firmware and installation manual are complete, and it is running in production in some greenhouses. Rollout to all fields is continuing.',
  },
};
