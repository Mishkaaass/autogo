export type WorkState={status:string;work_started_at:Date|null;work_finished_at:Date|null;has_before:boolean;has_after:boolean};
export function workDecision(s:WorkState,step:'start'|'finish'|'before'|'after'|'complete'):'ok'|'repeat'|'conflict'{
 if(s.status!=='in_service')return 'conflict';
 switch(step){
 case 'start':return s.work_started_at?'repeat':s.has_before?'ok':'conflict';
 case 'finish':return s.work_finished_at?'repeat':s.work_started_at?'ok':'conflict';
 case 'before':return !s.work_started_at&&!s.has_after?'ok':'conflict';
 case 'after':return s.has_before&&s.work_started_at&&s.work_finished_at?'ok':'conflict';
 case 'complete':return s.work_started_at&&s.work_finished_at&&s.has_before&&s.has_after?'ok':'conflict';
 }
}
