import { BarChart3 } from 'lucide-react'
import ModuleScaffold from '../../components/common/ModuleScaffold.jsx'

function DiagnosticsPage() {
  return (
    <ModuleScaffold
      kicker="STAGE 04 · POST-TEST ANALYTICS"
      title="Response Diagnostics"
      description="Upload student test CSVs to uncover item difficulty, discrimination index, distractor misconceptions, and topic mastery."
      moduleBadge="Planned · Module 5"
      icon={<BarChart3 size={22} />}
      emptyTitle="Post-test diagnostics dashboard is scheduled for Module 5"
      emptyDescription="Teachers will preview and validate CSV uploads, explore Recharts mastery & item statistics, and pinpoint misconceptions for remediation."
      capabilities={[
        {
          title: 'Guided CSV Pre-Flight',
          detail: 'Download sample templates and validate columns before running analytics.',
        },
        {
          title: 'Psychometric Item Stats',
          detail: 'Inspect item difficulty, discrimination index, and MCQ distractor traps.',
        },
        {
          title: 'Accessible Chart + Table Views',
          detail: 'Pair Recharts visualizations with sortable student and topic drill-down tables.',
        },
      ]}
      prevRoute={{ to: '/assessments', label: 'Assessment Studio' }}
      nextRoute={{ to: '/remediation', label: 'Targeted Remediation' }}
    />
  )
}

export default DiagnosticsPage
