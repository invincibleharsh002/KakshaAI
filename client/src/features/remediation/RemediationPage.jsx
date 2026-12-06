import { Sparkles } from 'lucide-react'
import ModuleScaffold from '../../components/common/ModuleScaffold.jsx'

function RemediationPage() {
  return (
    <ModuleScaffold
      kicker="STAGE 05 · FOLLOW-UP TEACHING"
      title="Targeted Remediation"
      description="Turn diagnostic weak spots into prioritized remedial lecture plans ranked by error rate and syllabus weightage."
      moduleBadge="Planned · Module 6"
      icon={<Sparkles size={22} />}
      emptyTitle="Targeted remediation planner is scheduled for Module 6"
      emptyDescription="Teachers will review auto-ranked weak topics, generate misconception-focused remedial lessons, and record quality ratings."
      capabilities={[
        {
          title: 'Priority Weak-Topic Queue',
          detail: 'Rank intervention targets automatically by Error Rate × Syllabus Weightage.',
        },
        {
          title: 'Misconception-Grounded Drafts',
          detail: 'Link distractor error patterns directly to worked examples from NCERT chunks.',
        },
        {
          title: 'Teacher Evaluation & Audit',
          detail: 'Rate correctness, curriculum alignment, and clarity while logging approvals.',
        },
      ]}
      prevRoute={{ to: '/diagnostics', label: 'Response Diagnostics' }}
      nextRoute={{ to: '/system', label: 'System Status' }}
    />
  )
}

export default RemediationPage
