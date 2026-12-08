import { sourceRevisions, revisionsEqual } from '../contracts/index.js';
export function hasCurrentVerification(issue:any,revisions:any) {
  return issue?.status==='VERIFIED' && revisionsEqual(issue.verification?.source_revisions,revisions);
}
export function hasCurrentIssueVerification(issue:any,current:any) {
  return issue?.status==='VERIFIED' && !!issue.verification
    && revisionsEqual(issue.verification.source_revisions,current);
}

/** 问题生命周期保存在运行时，报告不能通过删除问题或自标VERIFIED放行。 */
export function validateIssueLifecycle(report:any,state:any) {
  if(state.schema_version!=='3.1.0')return;
  const registry=state.issue_registry || {};
  const incoming=new Map((report.issues || []).map(i=>[i.issue_id,i]));
  const context=(issue:any,index?:number)=>`issue${index===undefined?'':'['+index+']'} issue_id=${String(issue?.issue_id||'missing')} status=${String(issue?.status||'missing')} fragment=${JSON.stringify({severity:issue?.severity,location:issue?.location,description:issue?.description,evidence:issue?.evidence,responsible_agent:issue?.responsible_agent}).slice(0,320)}`;
  for(const previous of Object.values(registry) as any[]) {
    if(['CRITICAL','MAJOR'].includes(previous.severity)&&!hasCurrentVerification(previous,sourceRevisions(state,'review'))&&!incoming.has(previous.issue_id))throw Error(`UNRESOLVED_ISSUE_OMITTED:${previous.issue_id}:location=${String(previous.location||'unknown')}`);
  }
  for(const [index,issue] of (report.issues || []).entries()) {
    const previous=Object.hasOwn(registry,issue.issue_id)?registry[issue.issue_id]:undefined;
    if(previous && previous.responsible_agent!==issue.responsible_agent)throw Error(`ISSUE_OWNER_CHANGE_REQUIRES_DIRECTOR:${context(issue,index)} expected_owner=${previous.responsible_agent}`);
    if(!previous && ['RESOLVED','VERIFIED'].includes(issue.status))throw Error(`ISSUE_INITIAL_STATUS_REQUIRED:${context(issue,index)} new issues must start OPEN or IN_PROGRESS`);
    if(issue.status==='RESOLVED') {
      const ownerStage={creative:'creative',screenwriter:'script',character:'assets',scene:'assets',storyboard:'shots','prompt-engineer':'prompts'}[issue.responsible_agent];
      const origin=previous?.reported_source_revisions;
      const current=sourceRevisions(state,'review');
      if(!origin || (ownerStage ? origin[ownerStage]===current[ownerStage] : revisionsEqual(origin,current))) throw Error(`ISSUE_REPAIR_ARTIFACT_REQUIRED:${context(issue,index)}`);
    }
    if(issue.status==='VERIFIED' && !hasCurrentVerification(previous,sourceRevisions(state,'review')))throw Error(`ISSUE_RECHECK_REQUIRED:${context(issue,index)}`);
    if(previous && (previous.severity==='CRITICAL'||previous.severity==='MAJOR') && !['CRITICAL','MAJOR'].includes(issue.severity))throw Error(`ISSUE_SEVERITY_DOWNGRADE:${context(issue,index)} previous_severity=${previous.severity}`);
  }
}
export function updateIssueRegistry(state:any,report:any) {
  state.issue_registry ||= {};
  for(const issue of report.issues || []) {
    const previous=Object.hasOwn(state.issue_registry,issue.issue_id)?state.issue_registry[issue.issue_id]:undefined;
    const {verification: _reportedVerification,...fields}=structuredClone(issue);
    Object.defineProperty(state.issue_registry,issue.issue_id,{enumerable:true,configurable:true,writable:true,value:{...fields,reported_source_revisions:previous?.reported_source_revisions || sourceRevisions(state,'review'),first_seen_revision:previous?.first_seen_revision || state.revision,last_report_revision:state.revision,...(issue.status==='VERIFIED'&&hasCurrentVerification(previous,sourceRevisions(state,'review'))?{verification:previous.verification}:{})}});
  }
}
/** 复审登记：核对已保存的修复报告和精确版本；语义复审仍由Reviewer执行。 */
export function verifyIssue(state:any,id:string,evidence:any) {
  const issue=state.issue_registry?.[id];
  const review=state.artifacts.review;
  if(!issue||issue.status!=='RESOLVED'||!review||review.stale)throw Error(`ISSUE_NOT_RESOLVED:仅可登记 next 返回的 RESOLVED 问题；当前状态=${issue?.status||'missing'}，审核${review?.stale?'已过期':'未就绪'}。先调用 next 获取当前待复核问题与版本，不要对 OPEN/VERIFIED 问题重复登记。`);
  const currentRevisions=sourceRevisions(state,'review');
  // expectedRevision is checked by the command boundary before this call. Bind omitted
  // metadata to that exact locked snapshot for older callers; supplied values remain exact-match only.
  const reviewRevision=evidence?.review_revision===undefined?review.revision:evidence.review_revision;
  const suppliedRevisions=evidence?.source_revisions ?? evidence?.input_revisions ?? currentRevisions;
  if(!evidence || typeof evidence.evidence!=='string'||!evidence.evidence.trim())throw Error('RECHECK_EVIDENCE_REQUIRED:content.evidence 必须写明对照当前责任材料与复核标准后的结论。');
  if(reviewRevision!==review.revision)throw Error(`RECHECK_REVISION_MISMATCH:使用 next 返回的 review_revision=${review.revision}。`);
  if(!revisionsEqual(suppliedRevisions,currentRevisions))throw Error('RECHECK_INPUT_REVISIONS_MISMATCH:将 next.input_revisions 原样传入 content.input_revisions 或 content.source_revisions，不改键和值。');
  issue.status='VERIFIED';
  issue.verification={evidence:evidence.evidence,review_revision:review.revision,source_revisions:currentRevisions,verified_at:new Date().toISOString()};
  state.revision++;
  return issue;
}
