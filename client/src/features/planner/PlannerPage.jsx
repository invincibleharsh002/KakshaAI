import { CalendarRange } from 'lucide-react'
import ModuleScaffold from '../../components/common/ModuleScaffold.jsx'

function PlannerPage() {
  return (
    <ModuleScaffold
      kicker="STAGE 02 · LESSON DESIGN"
      title="Period-Wise Teaching Planner"
      description="Convert chapter scope, topic weightage, and weekly period allocations into structured lesson drafts."
      moduleBadge="Planned · Module 3"
      icon={<CalendarRange size={22} />}
      emptyTitle="Period-wise teaching planner is scheduled for Module 3"
      emptyDescription="Teachers will specify weekly period budgets, review generated period cards with NCERT citations, and approve final teaching plans."
      capabilities={[
        {
          title: 'Weightage-Driven Pacing',
          detail: 'Automatically allocate periods proportionally to syllabus topic weightage.',
        },
        {
          title: 'Editable Period Cards',
          detail: 'Adjust activities, formative checks, and objectives per period inline.',
        },
        {
          title: 'Draft-to-Approved Workflow',
          detail: 'Keep AI outputs as editable drafts with printable lesson plan export.',
        },
      ]}
      prevRoute={{ to: '/curriculum', label: 'Curriculum Scope' }}
      nextRoute={{ to: '/assessments', label: 'Assessment Studio' }}
    />
  )
}

export default PlannerPage
