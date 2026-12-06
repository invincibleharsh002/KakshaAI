import { ClipboardCheck } from 'lucide-react'
import ModuleScaffold from '../../components/common/ModuleScaffold.jsx'

function AssessmentsPage() {
  return (
    <ModuleScaffold
      kicker="STAGE 03 · ASSESSMENT AUTHORING"
      title="Competency Assessment Studio"
      description="Build competency-tagged MCQs, short-answer, and case-based questions with automated validation."
      moduleBadge="Planned · Module 4"
      icon={<ClipboardCheck size={22} />}
      emptyTitle="Competency assessment studio is scheduled for Module 4"
      emptyDescription="Teachers will configure Bloom taxonomy blueprints, inspect 3-gate validation badges, edit stems or answer keys, and approve papers."
      capabilities={[
        {
          title: 'Blueprint Builder',
          detail: 'Mix MCQs, short-answer, and case-based items across Bloom taxonomy levels.',
        },
        {
          title: '3-Gate Validation Badges',
          detail: 'Surface Answer Check, Duplicate Check, and Format/Schema status per question.',
        },
        {
          title: 'Teacher vs. Student Print View',
          detail: 'Toggle answer keys and rubrics cleanly before classroom distribution.',
        },
      ]}
      prevRoute={{ to: '/planner', label: 'Teaching Planner' }}
      nextRoute={{ to: '/diagnostics', label: 'Response Diagnostics' }}
    />
  )
}

export default AssessmentsPage
