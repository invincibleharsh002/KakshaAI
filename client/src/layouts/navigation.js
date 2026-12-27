import {
  Activity,
  BarChart3,
  BookOpen,
  CalendarRange,
  ClipboardCheck,
  FilePenLine,
  FileSpreadsheet,
  LayoutDashboard,
  ScanLine,
  Search,
  Shapes,
  Sparkles,
} from 'lucide-react'

export const NAV_SECTIONS = [
  {
    label: 'WORKSPACE',
    items: [
      {
        to: '/',
        label: 'Overview',
        title: 'Overview',
        description: 'Chapter pipeline and studio readiness',
        icon: LayoutDashboard,
        end: true,
      },
      {
        to: '/system',
        label: 'System status',
        title: 'System status',
        description: 'API, database, and service health',
        icon: Activity,
      },
    ],
  },
  {
    label: 'TEACH & PLAN',
    items: [
      {
        to: '/curriculum',
        label: 'Curriculum',
        title: 'Curriculum & NCERT KB',
        description: 'Topics, outcomes, and indexed chunks',
        icon: BookOpen,
      },
      {
        to: '/knowledge-search',
        label: 'Knowledge Search',
        title: 'NCERT Knowledge Search',
        description: 'Vector search over indexed math chunks with KaTeX',
        icon: Search,
      },
      {
        to: '/figures-demo',
        label: 'Figures Demo',
        title: 'Deterministic Figure Engine',
        description: 'Black-and-white CBSE SVG & table figure catalog',
        icon: Shapes,
      },
      {
        to: '/planner',
        label: 'Teaching planner',
        title: 'Period-wise teaching planner',
        description: 'Structured chapter schedule drafts',
        icon: CalendarRange,
      },
    ],
  },
  {
    label: 'ASSESS & DIAGNOSE',
    items: [
      {
        to: '/assessments',
        label: 'Assessments',
        title: 'Competency assessment studio',
        description: 'Generate, validate, and approve items',
        icon: ClipboardCheck,
      },
      {
        to: '/generate-review',
        label: 'Generate & Review',
        title: 'RAG Question Generator & Review',
        description: 'Generate verified CBSE items with figures and approve drafts',
        icon: Sparkles,
      },
      {
        to: '/create-test',
        label: 'Create Test',
        title: 'Chapter-Wise & Unit Test Builder',
        description: 'Pick chapters and presets with live subtopic coverage & shortfalls',
        icon: FileSpreadsheet,
      },
      {
        to: '/omr',
        label: 'OMR Studio',
        title: 'OMR Generator & Browser Reader',
        description: 'Print A4 OMR sheets, scan photos locally, and export scored CSVs',
        icon: ScanLine,
      },
      {
        to: '/preboard-paper',
        label: 'Preboard Paper',
        title: 'CBSE Class X Preboard Paper',
        description: 'Blueprint generator, coverage report & KaTeX math view',
        icon: FileSpreadsheet,
      },
      {
        to: '/board-sample-papers',
        label: 'Pre-Board Papers',
        title: 'Pre-Board Sample Paper Studio',
        description: 'Create pre-board papers grounded in previous-year board papers',
        icon: FilePenLine,
      },
      {
        to: '/diagnostics',
        label: 'Diagnostics',
        title: 'Post-test diagnostics',
        description: 'CSV upload, item stats, and mastery',
        icon: BarChart3,
      },
      {
        to: '/remediation',
        label: 'Remediation',
        title: 'Targeted remediation',
        description: 'Ranked weak-topic follow-up plans',
        icon: Sparkles,
      },
    ],
  },
]

export function findRouteMeta(pathname) {
  for (const section of NAV_SECTIONS) {
    const match = section.items.find((item) =>
      item.end ? pathname === item.to : pathname.startsWith(item.to),
    )
    if (match) {
      return { section: section.label, ...match }
    }
  }
  return { section: 'WORKSPACE', ...NAV_SECTIONS[0].items[0] }
}
