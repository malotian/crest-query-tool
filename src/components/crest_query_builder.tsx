import React, { useState, useRef, useEffect, useCallback } from "react";
import "jsoneditor/dist/jsoneditor.css";

// lightweight types for this file (can be tightened incrementally)
type Op = 'eq'|'co'|'sw'|'gt'|'ge'|'lt'|'le'|'pr';
type Cond = { id: string; type: 'cond'; filter: { path: string; op: Op; val: any }; negated: boolean };
type Group = { id: string; type: 'group'; logic: 'and'|'or'; children: Array<Group|Cond>; negated: boolean };
type Node = Group | Cond;

// ── Icon component — uses `sz` prop to avoid JSX parser conflicts ──────────
const Ic = ({ d, sz=14, color="currentColor", st={} }) => (
  <svg width={sz} height={sz} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0,...st}}>
    <path d={d}/>
  </svg>
);

// Minimal icon path map used throughout the component. Kept small to avoid
// runtime ReferenceError when icons are referenced as `I.someIcon`.
const I: Record<string,string> = {
  check: "M5 13l4 4L19 7",
  copy: "M9 9h10v10H9z M5 5h10v10H5z",
  info: "M12 2v10 M12 18v.01",
  x: "M6 6L18 18 M6 18L18 6",
  play: "M5 3v18l15-9",
  inbox: "M3 7h18v13H3z",
  layers: "M12 2l10 6-10 6-10-6 10-6",
  eye: "M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z",
  chat: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
  compose: "M12 5v14 M5 12h14",
  bookmark: "M6 2h12v20l-6-4-6 4V2z",
  save: "M5 4h14v16H5z",
  tag: "M20 12l-8 8-8-8 8-8 8 8z",
  clock: "M12 6v6l4 2",
  load: "M12 2v20",
  trash: "M3 6h18 M8 6v12 M16 6v12",
  upload: "M12 3v14 M5 10h14",
  download: "M12 21v-14 M5 14h14",
  chevU: "M6 15l6-6 6 6",
  chevD: "M6 9l6 6 6-6",
  chevL: "M15 6l-6 6 6 6",
  chevR: "M9 6l6 6-6 6",
  plus: "M12 5v14 M5 12h14",
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  link: "M10 14a5 5 0 0 1 7 0l1 1",
  filter: "M22 3H2l8 9v7l4 2v-9l8-9z",
  send: "M22 2L11 13",
  refresh: "M21 10a9 9 0 1 0-3 6",
  search: "M21 21l-4.35-4.35",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z",
};
// ── Catalog ────────────────────────────────────────────────────────────────
const CATALOG = [
  { category:"AM Access", icon:"🌐", filters:[
    {label:"component = OAuth",path:"/payload/component",op:"eq",val:"OAuth"},
    {label:"eventName = AM-ACCESS-ATTEMPT",path:"/payload/eventName",op:"eq",val:"AM-ACCESS-ATTEMPT"},
    {label:"eventName = AM-ACCESS-OUTCOME",path:"/payload/eventName",op:"eq",val:"AM-ACCESS-OUTCOME"},
    {label:"eventName = AM-IDENTITY-CHANGE",path:"/payload/eventName",op:"eq",val:"AM-IDENTITY-CHANGE"},
    {label:"eventName = AM-LOGOUT",path:"/payload/eventName",op:"eq",val:"AM-LOGOUT"},
    {label:"eventName = AM-SESSION-IDLE_TIME_OUT",path:"/payload/eventName",op:"eq",val:"AM-SESSION-IDLE_TIME_OUT"},
    {label:"ip present",path:"/payload/client/ip",op:"pr"},
    {label:"path co /oauth2/access_token",path:"/payload/http/request/path",op:"co",val:"/oauth2/access_token"},
    {label:"path co /oauth2/authorize",path:"/payload/http/request/path",op:"co",val:"/oauth2/authorize"},
    {label:"path sw /oauth2",path:"/payload/http/request/path",op:"sw",val:"/oauth2"},
    {label:"principal present",path:"/payload/principal",op:"pr"},
    {label:"realm sw /alpha",path:"/payload/realm",op:"sw",val:"/alpha"},
    {label:"severity = error",path:"/payload/severity",op:"eq",val:"error"},
    {label:"status >= 400",path:"/payload/http/response/status",op:"ge",val:400},
    {label:"status < 400",path:"/payload/http/response/status",op:"lt",val:400},
    {label:"x-forwarded-for present",path:"/payload/http/request/headers/x-forwarded-for",op:"pr"},
  ]},
  { category:"AM Activity / Session", icon:"⏱️", filters:[
    {label:"component = Session",path:"/payload/component",op:"eq",val:"Session"},
    {label:"eventName = AM-SESSION_CREATED",path:"/payload/eventName",op:"eq",val:"AM-SESSION_CREATED"},
    {label:"eventName = AM-SESSION-LOGGED_OUT",path:"/payload/eventName",op:"eq",val:"AM-SESSION-LOGGED_OUT"},
    {label:"eventName = AM-SESSION-MAX_TIMED_OUT",path:"/payload/eventName",op:"eq",val:"AM-SESSION-MAX_TIMED_OUT"},
    {label:"operation = CREATE",path:"/payload/operation",op:"eq",val:"CREATE"},
    {label:"operation = UPDATE",path:"/payload/operation",op:"eq",val:"UPDATE"},
    {label:"topic = activity",path:"/payload/topic",op:"eq",val:"activity"},
    {label:"userId present",path:"/payload/userId",op:"pr"},
  ]},
  { category:"AM Authentication / Journey", icon:"🔐", filters:[
    {label:"component = Authentication",path:"/payload/component",op:"eq",val:"Authentication"},
    {label:"eventName = AM-LOGIN-COMPLETED",path:"/payload/eventName",op:"eq",val:"AM-LOGIN-COMPLETED"},
    {label:"eventName = AM-TREE-LOGIN-COMPLETED",path:"/payload/eventName",op:"eq",val:"AM-TREE-LOGIN-COMPLETED"},
    {label:"eventName = AM-TREE-LOGIN-STARTED",path:"/payload/eventName",op:"eq",val:"AM-TREE-LOGIN-STARTED"},
    {label:"journeyDuration > 1500",path:"/payload/entries/info/nodeExtraLogging/auditInfo/journeyDuration",op:"gt",val:1500},
    {label:"journeyDuration > 3000",path:"/payload/entries/info/nodeExtraLogging/auditInfo/journeyDuration",op:"gt",val:3000},
    {label:"journeyDuration < 500",path:"/payload/entries/info/nodeExtraLogging/auditInfo/journeyDuration",op:"lt",val:500},
    {label:"nodeOutcome = FAILED",path:"/payload/entries/info/nodeOutcome",op:"eq",val:"FAILED"},
    {label:"nodeOutcome = SUCCESS",path:"/payload/entries/info/nodeOutcome",op:"eq",val:"SUCCESS"},
    {label:"nodeType present",path:"/payload/entries/info/nodeType",op:"pr"},
    {label:"nodeType sw Scripted",path:"/payload/entries/info/nodeType",op:"sw",val:"Scripted"},
    {label:"realm = /alpha",path:"/payload/realm",op:"eq",val:"/alpha"},
    {label:"treeName present",path:"/payload/entries/info/treeName",op:"pr"},
    {label:"treeName sw Login",path:"/payload/entries/info/treeName",op:"sw",val:"Login"},
  ]},
  { category:"AM Config / Core", icon:"⚙️", filters:[
    {label:"changedFields present",path:"/payload/changedFields",op:"pr"},
    {label:"eventName = AM-CONFIG-CHANGE",path:"/payload/eventName",op:"eq",val:"AM-CONFIG-CHANGE"},
    {label:"level = DEBUG",path:"/payload/level",op:"eq",val:"DEBUG"},
    {label:"level = ERROR",path:"/payload/level",op:"eq",val:"ERROR"},
    {label:"level = WARN",path:"/payload/level",op:"eq",val:"WARN"},
    {label:"logger co Script",path:"/payload/logger",op:"co",val:"Script"},
    {label:"logger sw com.sun",path:"/payload/logger",op:"sw",val:"com.sun"},
    {label:"message co Exception",path:"/payload/message",op:"co",val:"Exception"},
  ]},
  { category:"Cross-source Correlation", icon:"🔗", filters:[
    {label:"ip present",path:"/payload/client/ip",op:"pr"},
    {label:"method = GET",path:"/payload/http/request/method",op:"eq",val:"GET"},
    {label:"method = POST",path:"/payload/http/request/method",op:"eq",val:"POST"},
    {label:"trackingIds present",path:"/payload/trackingIds",op:"pr"},
    {label:"transactionId present",path:"/payload/transactionId",op:"pr"},
  ]},
  { category:"Environment Access", icon:"🌍", filters:[
    {label:"eventName = ENVIRONMENT-ACCESS-OUTCOME",path:"/payload/eventName",op:"eq",val:"ENVIRONMENT-ACCESS-OUTCOME"},
    {label:"eventName = ESV-ACCESS-OUTCOME",path:"/payload/eventName",op:"eq",val:"ESV-ACCESS-OUTCOME"},
    {label:"elapsedTime > 250",path:"/payload/response/elapsedTime",op:"gt",val:250},
    {label:"elapsedTime <= 100",path:"/payload/response/elapsedTime",op:"le",val:100},
    {label:"status = FAILED",path:"/payload/response/status",op:"eq",val:"FAILED"},
    {label:"status = SUCCESS",path:"/payload/response/status",op:"eq",val:"SUCCESS"},
  ]},
  { category:"IDM Access / Auth", icon:"🗂️", filters:[
    {label:"eventName = access",path:"/payload/eventName",op:"eq",val:"access"},
    {label:"path co /openidm/managed",path:"/payload/http/request/path",op:"co",val:"/openidm/managed"},
    {label:"path sw /openidm/managed/user",path:"/payload/http/request/path",op:"sw",val:"/openidm/managed/user"},
    {label:"status >= 400",path:"/payload/http/response/status",op:"ge",val:400},
  ]},
  { category:"IDM Activity / Recon / Sync", icon:"🔄", filters:[
    {label:"changedFields present",path:"/payload/changedFields",op:"pr"},
    {label:"operation = CREATE",path:"/payload/operation",op:"eq",val:"CREATE"},
    {label:"operation = DELETE",path:"/payload/operation",op:"eq",val:"DELETE"},
    {label:"operation = PATCH",path:"/payload/operation",op:"eq",val:"PATCH"},
    {label:"operation = UPDATE",path:"/payload/operation",op:"eq",val:"UPDATE"},
    {label:"passwordChanged = true",path:"/payload/passwordChanged",op:"eq",val:"true"},
    {label:"status = FAILED",path:"/payload/status",op:"eq",val:"FAILED"},
    {label:"status = SUCCESS",path:"/payload/status",op:"eq",val:"SUCCESS"},
  ]},
  { category:"WS-Federation", icon:"🤝", filters:[
    {label:"eventName = AUTHN_ATTEMPT",path:"/payload/eventName",op:"eq",val:"AUTHN_ATTEMPT"},
    {label:"eventName = REQUEST_DENIED",path:"/payload/eventName",op:"eq",val:"REQUEST_DENIED"},
    {label:"eventName = SSO",path:"/payload/eventName",op:"eq",val:"SSO"},
    {label:"protocol = WSFED",path:"/payload/request/protocol",op:"eq",val:"WSFED"},
    {label:"role = IdP",path:"/payload/request/role",op:"eq",val:"IdP"},
  ]},
  { category:"Source Selectors", icon:"📡", filters:[
    {label:"am-access",path:"/source",op:"eq",val:"am-access"},
    {label:"am-authentication",path:"/source",op:"eq",val:"am-authentication"},
    {label:"am-everything",path:"/source",op:"eq",val:"am-everything"},
    {label:"environment-access",path:"/source",op:"eq",val:"environment-access"},
    {label:"idm-everything",path:"/source",op:"eq",val:"idm-everything"},
    {label:"idm-recon",path:"/source",op:"eq",val:"idm-recon"},
    {label:"ws-everything",path:"/source",op:"eq",val:"ws-everything"},
  ]},
];

const GROUP_COLORS=[
  {border:"#4299e1",bg:"rgba(66,153,225,0.06)",badge:"#2b6cb0",text:"#90cdf4"},
  {border:"#9f7aea",bg:"rgba(159,122,234,0.06)",badge:"#6b46c1",text:"#d6bcfa"},
  {border:"#48bb78",bg:"rgba(72,187,120,0.06)",badge:"#276749",text:"#9ae6b4"},
  {border:"#ed8936",bg:"rgba(237,137,54,0.06)",badge:"#c05621",text:"#fbd38d"},
  {border:"#f56565",bg:"rgba(245,101,101,0.06)",badge:"#9b2c2c",text:"#fed7d7"},
];
const OP_COLORS={eq:"#9cdcfe",co:"#f6ad55",sw:"#63b3ed",gt:"#fc8181",ge:"#fc8181",lt:"#f687b3",le:"#f687b3",pr:"#b794f4"};
const OPS=["eq","co","sw","gt","ge","lt","le","pr"];
const SOURCES=["am-everything","am-access","am-activity","am-authentication","am-config","am-core","environment-access","idm-everything","idm-access","idm-activity","idm-authentication","idm-recon","idm-sync","ws-everything","ws-activity","ws-config","ws-core"];
const TIME_PRESETS=["last 15 minutes","last 30 minutes","last 1 hour","last 6 hours","last 24 hours","today","yesterday","last 7 days"];
const ISO_RE=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

const FIELD_SUGGESTIONS=[
  {path:"/source",group:"Envelope",hint:"Top-level log source"},
  {path:"/timestamp",group:"Envelope",hint:"Top-level ingest timestamp (UTC)"},
  {path:"/type",group:"Envelope",hint:"Content type — application/json"},
  {path:"/payload/_id",group:"Common",hint:"UUID for the message object"},
  {path:"/payload/eventName",group:"Common",hint:"Audit event name"},
  {path:"/payload/timestamp",group:"Common",hint:"Event timestamp (UTC ISO-8601)"},
  {path:"/payload/transactionId",group:"Common",hint:"Cross-event transaction UUID"},
  {path:"/payload/trackingIds",group:"Common",hint:"Array of correlation ids"},
  {path:"/payload/trackingId",group:"Common",hint:"Single tracking id (WS-Fed)"},
  {path:"/payload/realm",group:"Common",hint:"Realm path — /, /alpha, /bravo"},
  {path:"/payload/principal",group:"Common",hint:"Authenticated principal array"},
  {path:"/payload/userId",group:"Common",hint:"Universal identifier for user"},
  {path:"/payload/runAs",group:"Common",hint:"Effective user for delegated ops"},
  {path:"/payload/status",group:"Common",hint:"Outcome — SUCCESS, FAILED"},
  {path:"/payload/operation",group:"Common",hint:"CRUD operation — CREATE, UPDATE, PATCH, DELETE"},
  {path:"/payload/objectId",group:"Common",hint:"Identifier of created/updated/deleted object"},
  {path:"/payload/revision",group:"Common",hint:"Object revision identifier"},
  {path:"/payload/component",group:"Common",hint:"Service component — OAuth, Session, Authentication"},
  {path:"/payload/topic",group:"Common",hint:"Audit topic — access, activity, config"},
  {path:"/payload/level",group:"Common",hint:"Log level — INFO, DEBUG, WARN, ERROR"},
  {path:"/payload/source",group:"Common",hint:"Payload-level source — audit"},
  {path:"/payload/severity",group:"Common",hint:"Severity — info, warn, error"},
  {path:"/payload/message",group:"Common",hint:"Log message text"},
  {path:"/payload/exception",group:"Common",hint:"Exception during journey (FAILED)"},
  {path:"/payload/result",group:"Common",hint:"Journey result — SUCCESSFUL or FAILED"},
  {path:"/payload/changedFields",group:"Common",hint:"Array of changed field names"},
  {path:"/payload/passwordChanged",group:"Common",hint:"IDM password change flag"},
  {path:"/payload/client/ip",group:"Network",hint:"Client IP address"},
  {path:"/payload/client/port",group:"Network",hint:"Client port number"},
  {path:"/payload/client/host",group:"Network",hint:"Client hostname"},
  {path:"/payload/server/ip",group:"Network",hint:"Server IP address"},
  {path:"/payload/server/port",group:"Network",hint:"Server port number"},
  {path:"/payload/server/hostname",group:"Network",hint:"WS-Fed server hostname"},
  {path:"/payload/http/request/method",group:"HTTP",hint:"HTTP method — GET, POST, PUT, DELETE"},
  {path:"/payload/http/request/path",group:"HTTP",hint:"Full HTTP request path/URL"},
  {path:"/payload/http/request/secure",group:"HTTP",hint:"HTTPS request — true/false"},
  {path:"/payload/http/queryParameters",group:"HTTP",hint:"HTTP query params map"},
  {path:"/payload/http/request/headers/accept",group:"HTTP",hint:"Accept header"},
  {path:"/payload/http/request/headers/accept-api-version",group:"HTTP",hint:"Accept-API-Version header"},
  {path:"/payload/http/request/headers/accept-encoding",group:"HTTP",hint:"Accept-Encoding header"},
  {path:"/payload/http/request/headers/authorization",group:"HTTP",hint:"Authorization header (use pr)"},
  {path:"/payload/http/request/headers/content-type",group:"HTTP",hint:"Content-Type request header"},
  {path:"/payload/http/request/headers/host",group:"HTTP",hint:"HTTP Host header"},
  {path:"/payload/http/request/headers/origin",group:"HTTP",hint:"Origin header"},
  {path:"/payload/http/request/headers/user-agent",group:"HTTP",hint:"User-Agent header"},
  {path:"/payload/http/request/headers/x-forwarded-for",group:"HTTP",hint:"X-Forwarded-For IP chain"},
  {path:"/payload/http/request/headers/x-forwarded-proto",group:"HTTP",hint:"X-Forwarded-Proto — https"},
  {path:"/payload/http/request/headers/x-real-ip",group:"HTTP",hint:"X-Real-IP actual client IP"},
  {path:"/payload/http/request/headers/x-requested-with",group:"HTTP",hint:"X-Requested-With"},
  {path:"/payload/http/response/status",group:"HTTP",hint:"HTTP response status code (numeric)"},
  {path:"/payload/response/status",group:"HTTP",hint:"Response status string — SUCCESS, FAILURE"},
  {path:"/payload/response/statusCode",group:"HTTP",hint:"Response status code"},
  {path:"/payload/response/detail",group:"HTTP",hint:"Detail message for statusCode"},
  {path:"/payload/response/elapsedTime",group:"HTTP",hint:"Time to execute (ms)"},
  {path:"/payload/response/elapsedTimeUnits",group:"HTTP",hint:"Elapsed time units — MILLISECONDS"},
  {path:"/payload/http/method",group:"Environment",hint:"HTTP method (environment-access)"},
  {path:"/payload/http/path",group:"Environment",hint:"HTTP path (environment-access)"},
  {path:"/payload/msg",group:"Environment",hint:"Short message — environment-access"},
  {path:"/payload/request/detail",group:"Environment",hint:"Request detail — auth_type: bearer_token"},
  {path:"/payload/request/protocol",group:"AM Access",hint:"Request protocol — CREST, PLL, SAML2"},
  {path:"/payload/request/operation",group:"AM Access",hint:"Request operation — READ, ACTION, QUERY"},
  {path:"/payload/entries",group:"AM Journey",hint:"Array of journey/node entries"},
  {path:"/payload/entries/info/treeName",group:"AM Journey",hint:"Journey (tree) name"},
  {path:"/payload/entries/info/nodeId",group:"AM Journey",hint:"Journey node UUID"},
  {path:"/payload/entries/info/nodeType",group:"AM Journey",hint:"Node type — PageNode, ScriptedDecisionNode"},
  {path:"/payload/entries/info/nodeOutcome",group:"AM Journey",hint:"Node outcome — SUCCESS, FAILED, True, False"},
  {path:"/payload/entries/info/displayName",group:"AM Journey",hint:"Node display name"},
  {path:"/payload/entries/info/authLevel",group:"AM Journey",hint:"Authentication level (numeric string)"},
  {path:"/payload/entries/info/nodeExtraLogging/auditInfo/journeyDuration",group:"AM Journey",hint:"Total journey duration (ms)"},
  {path:"/payload/entries/info/nodeExtraLogging/auditInfo/authTime",group:"AM Journey",hint:"Auth time within journey"},
  {path:"/payload/before",group:"AM Config",hint:"JSON object state before config change"},
  {path:"/payload/after",group:"AM Config",hint:"JSON object state after config change"},
  {path:"/payload/logger",group:"Debug",hint:"Java class name that generated the log"},
  {path:"/payload/logFile",group:"Debug",hint:"Origin log file — server.log, admin-api.log"},
  {path:"/payload/mapping",group:"IDM",hint:"IDM reconciliation mapping name"},
  {path:"/payload/situation",group:"IDM",hint:"Recon situation — CONFIRMED, FOUND, ABSENT"},
  {path:"/payload/action",group:"IDM",hint:"Recon/sync action — CREATE, UPDATE, IGNORE"},
  {path:"/payload/reconId",group:"IDM",hint:"Reconciliation run identifier"},
  {path:"/payload/sourceObjectId",group:"IDM",hint:"IDM source object identifier"},
  {path:"/payload/targetObjectId",group:"IDM",hint:"IDM target object identifier"},
  {path:"/payload/roles",group:"IDM",hint:"Roles array — [\"internal/role/openidm-reg\"]"},
  {path:"/payload/request/adapterId",group:"WS-Fed",hint:"WS adapter instance id"},
  {path:"/payload/request/connectionId",group:"WS-Fed",hint:"WS federation realm id"},
  {path:"/payload/request/role",group:"WS-Fed",hint:"WS role — IdP, SP"},
  {path:"/payload/request/subject",group:"WS-Fed",hint:"WS subject username"},
  {path:"/payload/request/app",group:"WS-Fed",hint:"WS target application URL"},
  {path:"/payload/request/authType",group:"WS-Fed",hint:"Auth type — Bearer, Basic"},
  {path:"/payload/request/adminSessionId",group:"WS-Fed",hint:"WS admin session id"},
  {path:"/payload/request/component",group:"WS-Fed",hint:"WS config component"},
  {path:"/payload/request/partnerId",group:"WS-Fed",hint:"WS partner/federation realm id"},
  {path:"/payload/request/roles",group:"WS-Fed",hint:"WS administrative roles array"},
  {path:"/payload/request/user",group:"WS-Fed",hint:"WS admin username"},
];
const FS=FIELD_SUGGESTIONS.filter((v,i,a)=>a.findIndex(x=>x.path===v.path)===i);

// ── Tree helpers ───────────────────────────────────────────────────────────
let _gid = 4000;
const uid = (): string => String(++_gid);
const makeGroup = (logic: 'and' | 'or' = 'and'): Group => ({ id: uid(), type: 'group', logic, children: [] as Node[], negated: false });
const makeCond = (f: Partial<{path:string;op:Op;val:any}>): Cond => ({ id: uid(), type: 'cond', filter: { path: f.path || '', op: (f.op || 'eq') as Op, val: f.val ?? '' }, negated: false });
const makeBlank = (): Cond => ({ id: uid(), type: 'cond', filter: { path: '', op: 'eq', val: '' }, negated: false });

function fmtVal(op,val){if(op==="pr")return"";if(typeof val==="number")return String(val);if(!isNaN(val)&&val!=="")return String(Number(val));return'"'+val+'"';}
function renderNode(n){
  if(!n)return"";
  if(n.type==="cond"){const{path,op,val}=n.filter;if(!path)return"";const base=op==="pr"?path+" pr":path+" "+op+" "+fmtVal(op,val);return n.negated?"!("+base+")":base;}
  const parts=(n.children||[]).map(renderNode).filter(Boolean);if(!parts.length)return"";
  const joined=parts.length===1?parts[0]:"("+parts.join(" "+n.logic+" ")+")";return n.negated?"!("+joined+")":joined;
}
function parseFilter(str){
  str=str.trim();if(!str||str==="true")return makeGroup("and");
  function ts(s,op){const p=[];let d=0,c="";for(let i=0;i<s.length;i++){if(s[i]==="(")d++;else if(s[i]===")")d--;const t=" "+op+" ";if(d===0&&s.slice(i,i+t.length).toLowerCase()===t){p.push(c.trim());c="";i+=t.length-1;continue;}c+=s[i];}p.push(c.trim());return p.length>1?p:null;}
  function pe(s){s=s.trim();const neg=s.startsWith("!(");if(neg)s=s.slice(2,s.length-1).trim();if(s.startsWith("(")&&s.endsWith(")"))s=s.slice(1,-1).trim();const ap=ts(s,"and");if(ap){const g=makeGroup("and");g.negated=neg;g.children=ap.map(pe);return g;}const op=ts(s,"or");if(op){const g=makeGroup("or");g.negated=neg;g.children=op.map(pe);return g;}const pm=s.match(/^(.+?)\s+pr$/i);if(pm){const c=makeCond({path:pm[1].trim(),op:"pr",val:""});c.negated=neg;return c;}const m=s.match(/^(.+?)\s+(eq|co|sw|gt|ge|lt|le)\s+"?([^"]*)"?$/i);if(m){const v=!isNaN(m[3])&&m[3]!==""?Number(m[3]):m[3];const c=makeCond({path:m[1].trim(),op:m[2].toLowerCase(),val:v});c.negated=neg;return c;}const c=makeCond({path:s,op:"eq",val:""});c.negated=neg;return c;}
  try{const p=pe(str);if(p.type==="group")return p;const r=makeGroup("and");r.children=[p];return r;}catch{return makeGroup("and");}
}
function tIns(root,tid,node){if(!root||root.type==="cond")return root;if(root.id===tid)return{...root,children:[...root.children,node]};return{...root,children:root.children.map(c=>tIns(c,tid,node))};}
function tUpd(root,id,fn){if(!root)return root;if(root.id===id)return fn(root);if(root.type==="cond")return root;return{...root,children:root.children.map(c=>tUpd(c,id,fn))};}
function tDel(root,id){if(!root||root.type==="cond")return root;return{...root,children:root.children.filter(c=>c.id!==id).map(c=>tDel(c,id))};}
function tMov(root,id,dir){if(!root||root.type==="cond")return root;const idx=root.children.findIndex(c=>c.id===id);if(idx!==-1){const ch=[...root.children];const ni=dir==="up"?idx-1:idx+1;if(ni>=0&&ni<ch.length)[ch[idx],ch[ni]]=[ch[ni],ch[idx]];return{...root,children:ch.map(c=>tMov(c,id,dir))};}return{...root,children:root.children.map(c=>tMov(c,id,dir))};}

function urlEnc(s){return String(s).replace(/ /g,"%20").replace(/"/g,"%22").replace(/\(/g,"%28").replace(/\)/g,"%29").replace(/\//g,"%2F");}
function bldParams(filter,source,pageSize,beginTime,endTime,txId,cookie,fields){
  const p=[];p.push(["source",source||"am-authentication"]);p.push(["_pageSize",pageSize||"1000"]);
  if(beginTime)p.push(["beginTime",beginTime]);if(endTime)p.push(["endTime",endTime]);
  if(txId)p.push(["transactionId",txId]);if(cookie)p.push(["_pagedResultsCookie",cookie]);
  if(fields)p.push(["_fields",fields]);p.push(["_queryFilter",filter||"true"]);return p;
}
function bldCurl(baseUrl,apiKey,apiSecret,headers,filter,source,pageSize,beginTime,endTime,txId,cookie,fields,useTail){
  const h = Array.isArray(headers) ? headers : [];
  const devRelative = typeof import.meta !== 'undefined' && (import.meta as any).env && (import.meta as any).env.DEV && (!baseUrl || baseUrl === "");
  const urlBase = devRelative ? '' : (baseUrl || "https://<tenant>.id.forgerock.io");
  const url = (urlBase ? urlBase : '') + "/monitoring/logs" + (useTail ? "/tail" : "");
  const params=bldParams(filter,source,pageSize,beginTime,endTime,txId,cookie,fields);
  const lines=["curl -G \\","  --request GET '"+url+"' \\","  --header 'x-api-key: "+(apiKey||"<API_KEY>")+"' \\","  --header 'x-api-secret: "+(apiSecret||"<API_SECRET>")+"' \\"];
  h.filter(x=>x&&x.key).forEach(x=>lines.push("  --header '"+x.key+": "+(x.value||"<value>")+"' \\"));
  params.forEach(([k,v],i)=>{const last=i===params.length-1;lines.push("  --data '"+k+"="+(k==="_queryFilter"?urlEnc(v):v)+"'"+(last?"":" \\"));});
  return lines.join("\n");
}
function bldUrl(baseUrl,filter,source,pageSize,beginTime,endTime,txId,cookie,fields,useTail){
  const devRelative = typeof import.meta !== 'undefined' && (import.meta as any).env && (import.meta as any).env.DEV && (!baseUrl || baseUrl === "");
  const urlBase = devRelative ? '' : (baseUrl || "https://<tenant>.id.forgerock.io");
  const url = (urlBase ? urlBase : '') + "/monitoring/logs" + (useTail ? "/tail" : "");
  const params=bldParams(filter,source,pageSize,beginTime,endTime,txId,cookie,fields);
  return url+"?"+params.map(([k,v])=>k+"="+(k==="_queryFilter"?urlEnc(v):encodeURIComponent(v))).join("&");
}

function bldPostman(baseUrl,apiKey,apiSecret,headers,filter,source,pageSize,beginTime,endTime,txId){
  const h=Array.isArray(headers)?headers:[];
  const devRelative = typeof import.meta !== 'undefined' && (import.meta as any).env && (import.meta as any).env.DEV && (!baseUrl || baseUrl === "");
  const urlBase = devRelative ? '' : (baseUrl || "https://<tenant>.id.forgerock.io");
  const url = (urlBase ? urlBase : '') + "/monitoring/logs";
  const params=bldParams(filter,source,pageSize,beginTime,endTime,txId,"",
"");
  return JSON.stringify({info:{name:"AIC CREST Query",schema:"https://schema.getpostman.com/json/collection/v2.1.0/collection.json"},item:[{name:"Query Logs",request:{method:"GET",header:[{key:"x-api-key",value:apiKey||"<API_KEY>"},{key:"x-api-secret",value:apiSecret||"<API_SECRET>"},...h.filter(x=>x&&x.key).map(x=>({key:x.key,value:x.value||""}))],url:{raw:url,host:[url],query:params.map(([k,v])=>({key:k,value:v}))}}}]},null,2);
}


function valCond(f){if(!f.path)return"Path required";if(f.op!=="pr"&&(f.val===""||f.val===null||f.val===undefined))return"Value required for "+f.op;return null;}
function valIso(s){return!s||ISO_RE.test(s);}
function resolveTR(str){
  const now=new Date();const m=str.match(/last\s+(\d+)\s+(minute|hour|day|week)s?/i);
  if(m){
    const n = parseInt(m[1]);
    const key = m[2].toLowerCase() as 'minute'|'hour'|'day'|'week';
    const msMap: Record<string,number> = {minute:60000,hour:3600000,day:86400000,week:604800000};
    const ms = msMap[key] || 0;
    return { beginTime: new Date(now.getTime() - n * ms).toISOString(), endTime: now.toISOString() };
  }
  if(/today/i.test(str)){const b=new Date(now);b.setHours(0,0,0,0);return{beginTime:b.toISOString(),endTime:now.toISOString()};}
  if(/yesterday/i.test(str)){const b=new Date(now);b.setDate(b.getDate()-1);b.setHours(0,0,0,0);const e=new Date(b);e.setHours(23,59,59,999);return{beginTime:b.toISOString(),endTime:e.toISOString()};}
  return null;
}

// ── Local saves ────────────────────────────────────────────────────────────
const LS_KEY="aic_crest_saves_v1";
function loadSaves(){try{return JSON.parse(localStorage.getItem(LS_KEY)||"[]");}catch{return[];}}
function writeSaves(s){try{localStorage.setItem(LS_KEY,JSON.stringify(s));}catch{}}

// ── Small components ───────────────────────────────────────────────────────
function CopyBtn({text,label}:{text:string;label?:string}){
  const [c,setC]=useState<boolean>(false);
  return <button onClick={()=>{navigator.clipboard.writeText(text);setC(true);setTimeout(()=>setC(false),1500);}}
    style={{display:"flex",alignItems:"center",gap:4,fontSize:10,padding:"2px 8px",borderRadius:4,border:"1px solid "+(c?"#276749":"#374151"),background:c?"#22543d":"#1f2937",color:c?"#9ae6b4":"#6b7280",cursor:"pointer",marginLeft:6,flexShrink:0}}>
    <Ic d={c?I.check:I.copy} sz={11} color={c?"#9ae6b4":"#6b7280"}/>{c?"Copied":(label||"Copy")}
  </button>;
}

function Tag({label,color}:{label:string;color:string}){return <span style={{fontSize:10,background:color+"22",color,border:"1px solid "+color+"44",borderRadius:10,padding:"1px 8px"}}>{label}</span>;}

function IsoInput({label,value,onChange}:{label:string;value:string;onChange:(v:string)=>void}){
  const ok=valIso(value);
  const dtLocal=value?value.replace('Z','').slice(0,16):'';
  function handlePicker(e:React.ChangeEvent<HTMLInputElement>){
    if(e.target.value) onChange(e.target.value+':00.000Z');
    else onChange('');
  }
  return (
    <div style={{display:'flex',alignItems:'center',gap:4,flexShrink:0}}>
      <span style={{fontSize:10,color:'#6b7280',whiteSpace:'nowrap',flexShrink:0}}>{label}</span>
      <input
        type="datetime-local"
        value={dtLocal}
        onChange={handlePicker}
        title={label+" (UTC)"}
        style={{background:'#111827',border:'1px solid '+(value?(ok?'#2b6cb0':'#744210'):'#1f2937'),borderRadius:5,color:value?'#90cdf4':'#6b7280',padding:'2px 5px',fontSize:11,outline:'none',colorScheme:'dark',width:148,boxSizing:'border-box' as React.CSSProperties['boxSizing'],flexShrink:0}}
      />
      {!ok&&value&&<Ic d={I.info} sz={11} color="#fc8181"/>}
    </div>
  );
}

// ── Execute hook ───────────────────────────────────────────────────────────
function useExec({baseUrl,apiKey,apiSecret,customHeaders,source,pageSize,beginTime,endTime,txId,fields,useTail,setTab,setLiveResp}:{
  baseUrl:string,apiKey:string,apiSecret:string,customHeaders:any[],source:string,pageSize:string,beginTime:string,endTime:string,txId:string,fields:string,useTail:boolean,setTab:(s:string)=>void,setLiveResp:(r:any)=>void
}){
  const [running,setRunning]=useState<boolean>(false);
  const [progress,setProgress]=useState<any|null>(null);
  const abRef=useRef<AbortController|null>(null);
  async function execute(filter,fetchAll=false){
    setRunning(true);
    setProgress({page:1,fetched:0});
    abRef.current = new AbortController();
    const headersObj: Record<string,string> = {};
    if(apiKey) headersObj['x-api-key'] = apiKey;
    if(apiSecret) headersObj['x-api-secret'] = apiSecret;
    (Array.isArray(customHeaders)?customHeaders:[]).filter(x=>x?.key).forEach(x=>{headersObj[x.key]=x.value;});
    let all: any[] = [];
    let cookie: string | null = null;
    let page = 0;
    let rc: number | null = null;
    try{
      do{
        page++;
        const p = new URLSearchParams();
        p.set('source', source || 'am-authentication');
        p.set('_pageSize', pageSize || '1000');
        if(beginTime) p.set('beginTime', beginTime);
        if(endTime) p.set('endTime', endTime);
        if(txId) p.set('transactionId', txId);
        if(fields) p.set('_fields', fields);
        if(cookie) p.set('_pagedResultsCookie', cookie);
        p.set('_queryFilter', filter || 'true');

        const devMode = (import.meta as any).env?.DEV;
        // In dev always use relative URL (Vite dynamic proxy handles CORS).
        // In prod use the full baseUrl directly.
        const url = (devMode ? '' : (baseUrl || '')) + "/monitoring/logs" + (useTail ? "/tail" : "") + "?" + p.toString();
        if(devMode && baseUrl) headersObj['x-proxy-target'] = baseUrl;

        const res = await fetch(url, { method: 'GET', headers: headersObj, signal: abRef.current!.signal });
        if(!res.ok){
          const text = await res.text().catch(()=>null);
          throw new Error('HTTP '+res.status + (text?(': '+text):''));
        }
        const data = await res.json().catch(()=>({result:[]}));
        all = [...all, ...(data.result || [])];
        rc = (data.resultCount ?? all.length) as number;
        cookie = data.pagedResultsCookie || null;
        setProgress({page,fetched:all.length,total:rc});
        setLiveResp({result:all,resultCount:rc,pagedResultsCookie:cookie,_pagesLoaded:page});
        if(!fetchAll || !cookie) break;
      }while(cookie && !abRef.current!.signal.aborted);
      setTab('response');
    }catch(e:any){
      if(e.name !== 'AbortError') alert('Execute failed: ' + (e.message || String(e)));
    }
    setRunning(false); setProgress(null);
  }
  function abort(){abRef.current?.abort();setRunning(false);setProgress(null);}
  return{execute,abort,running,progress};
}

// ── Execute button ─────────────────────────────────────────────────────────
function ExecBtn({onExecute,running,onAbort,progress,disabled}){
  const[fa,setFa]=useState(false);
  return(
    <div style={{display:"flex",alignItems:"center",flexShrink:0}}>
      {running?(
        <button onClick={onAbort} style={{padding:"6px 12px",borderRadius:"7px 0 0 7px",border:"none",background:"#744210",color:"#fbd38d",fontWeight:700,cursor:"pointer",fontSize:12,display:"flex",alignItems:"center",gap:6}}>
          <span style={{display:"inline-block",width:10,height:10,border:"2px solid #fbd38d",borderTopColor:"transparent",borderRadius:"50%",animation:"spin 0.7s linear infinite"}}/>
          {progress?`p${progress.page} · ${progress.fetched}`:"…"} <Ic d={I.x} sz={11} color="#fbd38d"/>
        </button>
      ):(
        <button onClick={()=>onExecute(fa)} disabled={disabled} style={{padding:"6px 12px",borderRadius:fa?"7px 0 0 7px":"7px",border:"none",background:disabled?"#1f2937":"linear-gradient(135deg,#38a169,#2b6cb0)",color:disabled?"#4a5568":"#fff",fontWeight:700,cursor:disabled?"not-allowed":"pointer",fontSize:12,display:"flex",alignItems:"center",gap:5}}>
          <Ic d={I.play} sz={11} color={disabled?"#4a5568":"#fff"}/>{fa?"Run all pages":"Run"}
        </button>
      )}
      {!running&&(
        <button onClick={()=>setFa(p=>!p)} title={fa?"Fetch ALL pages":"Fetch one page"}
          style={{padding:"6px 10px",borderRadius:"0 7px 7px 0",border:"none",borderLeft:"1px solid rgba(255,255,255,0.15)",background:fa?"#276749":"#2d3748",color:fa?"#9ae6b4":"#718096",cursor:"pointer",fontSize:11,fontWeight:700}}>
          {fa?"∞":"1"}
        </button>
      )}
    </div>
  );
}

// ── Save/Load modal ────────────────────────────────────────────────────────
function SaveModal({onClose,onLoad,currentState}){
  const[saves,setSaves]=useState(loadSaves);const[name,setName]=useState("");const[tab,setTab]=useState("load");
  function doSave(){if(!name.trim())return;const e={id:Date.now(),name:name.trim(),savedAt:new Date().toLocaleString(),state:currentState};const u=[e,...saves].slice(0,50);writeSaves(u);setSaves(u);setName("");setTab("load");}
  function doDel(id){const u=saves.filter(s=>s.id!==id);writeSaves(u);setSaves(u);}
  function doExport(){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(saves,null,2)],{type:"application/json"}));a.download="aic_saves.json";a.click();}
  function doImport(e){
    const f = (e.target as HTMLInputElement).files?.[0];
    if(!f) return;
    const r = new FileReader();
    r.onload = ev => {
      try{
        const res = (ev.target && (ev.target as FileReader).result) ?? "";
        const text = typeof res === 'string' ? res : new TextDecoder().decode(res as ArrayBuffer);
        const imp = JSON.parse(text);
        const m = [...imp, ...saves].filter((v,i,a)=>a.findIndex(x=>x.id===v.id)===i).slice(0,50);
        writeSaves(m); setSaves(m);
      }catch{alert("Invalid file");}
    };
    r.readAsText(f);
  }
  return(
    <div style={{position:"fixed",inset:0,background:"rgba(0,0,0,0.7)",zIndex:200,display:"flex",alignItems:"center",justifyContent:"center"}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
      <div style={{background:"#111827",border:"1px solid #2d3748",borderRadius:12,width:520,maxHeight:"80vh",display:"flex",flexDirection:"column",overflow:"hidden"}}>
        <div style={{padding:"14px 16px",borderBottom:"1px solid #1f2937",display:"flex",alignItems:"center",gap:10}}>
          <Ic d={I.bookmark} sz={16} color="#90cdf4"/>
          <span style={{fontWeight:700,fontSize:14,color:"#e2e8f0"}}>Saved Queries</span>
          <div style={{flex:1}}/>
          <div style={{display:"flex",borderRadius:6,overflow:"hidden",border:"1px solid #2d3748"}}>
            {[["load","Load"],["save","Save"]].map(([t,l])=>(
              <button key={t} onClick={()=>setTab(t)} style={{padding:"4px 14px",fontSize:12,fontWeight:600,border:"none",cursor:"pointer",background:tab===t?"#2b6cb0":"#1a202c",color:tab===t?"#fff":"#6b7280"}}>{l}</button>
            ))}
          </div>
          <button onClick={onClose} style={{background:"none",border:"none",color:"#4a5568",cursor:"pointer",padding:0,marginLeft:4}}><Ic d={I.x} sz={16} color="#4a5568"/></button>
        </div>
        {tab==="save"&&(
          <div style={{padding:"16px"}}>
            <div style={{fontSize:12,color:"#718096",marginBottom:8}}>Save current query, composer state, and config as a named bookmark</div>
            <div style={{display:"flex",gap:8}}>
              <input value={name} onChange={e=>setName(e.target.value)} onKeyDown={e=>e.key==="Enter"&&doSave()} placeholder="e.g. Failed logins – prod" autoFocus
                style={{flex:1,background:"#0d1117",border:"1px solid #2d3748",borderRadius:6,color:"#e2e8f0",padding:"8px 12px",fontSize:13,outline:"none"}}/>
              <button onClick={doSave} disabled={!name.trim()} style={{padding:"8px 16px",borderRadius:7,border:"none",background:name.trim()?"linear-gradient(135deg,#4299e1,#805ad5)":"#1f2937",color:name.trim()?"#fff":"#4a5568",fontWeight:700,cursor:name.trim()?"pointer":"not-allowed",fontSize:13,display:"flex",alignItems:"center",gap:6}}>
                <Ic d={I.save} sz={13} color={name.trim()?"#fff":"#4a5568"}/>Save
              </button>
            </div>
          </div>
        )}
        {tab==="load"&&<>
          <div style={{flex:1,overflowY:"auto"}}>
            {saves.length===0?(
              <div style={{textAlign:"center",padding:"40px 16px",color:"#4a5568"}}>
                <Ic d={I.bookmark} sz={32} color="#2d3748" st={{display:"block",margin:"0 auto 10px"}}/>
                <div style={{fontSize:13}}>No saved queries yet</div>
                <div style={{fontSize:11,marginTop:4}}>Switch to Save tab to bookmark the current query</div>
              </div>
            ):saves.map(s=>(
              <div key={s.id} style={{padding:"10px 16px",borderBottom:"1px solid #1a202c",display:"flex",alignItems:"center",gap:10}}
                onMouseOver={e=>e.currentTarget.style.background="#0d1117"} onMouseOut={e=>e.currentTarget.style.background="none"}>
                <Ic d={I.tag} sz={14} color="#4a5568"/>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:13,color:"#e2e8f0",fontWeight:500,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{s.name}</div>
                  <div style={{fontSize:10,color:"#4a5568",marginTop:2,display:"flex",alignItems:"center",gap:8}}>
                    <span style={{display:"flex",alignItems:"center",gap:3}}><Ic d={I.clock} sz={10} color="#4a5568"/>{s.savedAt}</span>
                    {s.state?.filter&&<span style={{fontFamily:"monospace",color:"#374151",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",maxWidth:180}}>{s.state.filter}</span>}
                  </div>
                </div>
                <button onClick={()=>{onLoad(s.state);onClose();}}
                  style={{padding:"4px 12px",borderRadius:6,border:"1px solid #2b6cb0",background:"#1e3a5f",color:"#90cdf4",cursor:"pointer",fontSize:11,fontWeight:600,display:"flex",alignItems:"center",gap:5,flexShrink:0}}>
                  <Ic d={I.load} sz={11} color="#90cdf4"/>Load
                </button>
                <button onClick={()=>doDel(s.id)} style={{background:"none",border:"none",color:"#4a5568",cursor:"pointer",padding:"4px",flexShrink:0}}><Ic d={I.trash} sz={13} color="#4a5568"/></button>
              </div>
            ))}
          </div>
          <div style={{padding:"10px 16px",borderTop:"1px solid #1f2937",display:"flex",gap:8,justifyContent:"flex-end"}}>
            <label style={{display:"flex",alignItems:"center",gap:6,padding:"5px 12px",borderRadius:6,border:"1px solid #2d3748",background:"#1a202c",color:"#6b7280",cursor:"pointer",fontSize:11,fontWeight:600}}>
              <Ic d={I.upload} sz={12} color="#6b7280"/>Import<input type="file" accept=".json" onChange={doImport} style={{display:"none"}}/>
            </label>
            <button onClick={doExport} disabled={saves.length===0}
              style={{display:"flex",alignItems:"center",gap:6,padding:"5px 12px",borderRadius:6,border:"1px solid #2d3748",background:"#1a202c",color:saves.length?"#6b7280":"#374151",cursor:saves.length?"pointer":"not-allowed",fontSize:11,fontWeight:600}}>
              <Ic d={I.download} sz={12} color={saves.length?"#6b7280":"#374151"}/>Export all
            </button>
          </div>
        </>}
      </div>
    </div>
  );
}

// ── Response Viewer helpers ────────────────────────────────────────────────
function getNested(obj,path){return path.split(".").reduce((o,k)=>(o!=null?o[k]:undefined),obj);}

function EvBadges({item}){
  const p=item.payload||item;
  const lc={ERROR:["#742a2a","#fc8181"],WARN:["#744210","#f6ad55"],WARNING:["#744210","#f6ad55"],DEBUG:["#1a365d","#63b3ed"]};
  const lvl=lc[p.level]||["#1a202c","#6b7280"];
  const lb=lvl[0]; const lf=lvl[1];
  const pStatus=p.status||(p.response&&p.response.status)||"";
  const stF=["FAILED","FAILURE","failure"].includes(pStatus);
  const entry0info=p.entries&&p.entries[0]&&p.entries[0].info;
  return(
    <div style={{display:"flex",gap:4,flexWrap:"wrap",alignItems:"center",flex:1,overflow:"hidden"}}>
      {p.timestamp&&<span style={{fontSize:10,color:"#4a5568",fontFamily:"monospace",flexShrink:0}}>{p.timestamp}</span>}
      {p.eventName&&<span style={{fontSize:10,background:"#1e3a5f",color:"#90cdf4",borderRadius:4,padding:"1px 6px",flexShrink:0}}>{p.eventName}</span>}
      {p.level&&<span style={{fontSize:10,background:lb,color:lf,borderRadius:4,padding:"1px 6px",flexShrink:0}}>{p.level}</span>}
      {pStatus&&<span style={{fontSize:10,background:stF?"#742a2a":"#276749",color:stF?"#fc8181":"#9ae6b4",borderRadius:4,padding:"1px 6px",flexShrink:0}}>{pStatus}</span>}
      {p.realm&&<span style={{fontSize:10,color:"#d6bcfa",flexShrink:0}}>{p.realm}</span>}
      {p.component&&<span style={{fontSize:10,color:"#f6ad55",flexShrink:0}}>{p.component}</span>}
      {p.principal&&<span style={{fontSize:10,color:"#9ae6b4",flexShrink:0}}>👤 {Array.isArray(p.principal)?p.principal[0]:p.principal}</span>}
      {entry0info&&entry0info.treeName&&<span style={{fontSize:10,color:"#b794f4",flexShrink:0}}>🌿 {entry0info.treeName}</span>}
      {entry0info&&entry0info.nodeOutcome&&<span style={{fontSize:10,background:entry0info.nodeOutcome==="FAILED"?"#742a2a":"#1a202c",color:entry0info.nodeOutcome==="FAILED"?"#fc8181":"#718096",borderRadius:4,padding:"1px 6px",flexShrink:0}}>{entry0info.nodeOutcome}</span>}
    </div>
  );
}

// ── Response Viewer ────────────────────────────────────────────────────────
function extractPaths(obj:any, prefix="", depth=0):string[]{
  if(depth>5||!obj||typeof obj!=="object") return [];
  return Object.keys(obj).flatMap(k=>{
    const path=prefix?prefix+"."+k:k;
    const val=obj[k];
    if(val&&typeof val==="object"&&!Array.isArray(val)) return[path,...extractPaths(val,path,depth+1)];
    return[path];
  });
}

function applyFilter(fText:string, results:any[], opts?:{caseSensitive?:boolean,wholeWord?:boolean,useRegex?:boolean}):any[]{
  const caseSensitive = !!opts?.caseSensitive;
  const wholeWord = !!opts?.wholeWord;
  const useRegex = !!opts?.useRegex;
  if(!fText.trim()) return results;
  const parts=fText.trim().split(/\s+/);
  const hasEq=parts.some(p=>p.includes("="));
  if(hasEq){
    return results.filter((item:any)=>parts.every(part=>{
      const ei=part.indexOf("=");
      if(ei===-1){
        // normal term: respect wholeWord/case
        const target=JSON.stringify(item);
        if(wholeWord){
          const esc=part.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
          const re=new RegExp("\\b"+esc+"\\b", caseSensitive?"":"i");
          return re.test(target);
        }
        return caseSensitive?target.includes(part):target.toLowerCase().includes(part.toLowerCase());
      }
      const field=part.slice(0,ei);const val=part.slice(ei+1);
      if(!field) return true;
      const actual=getNested(item,field);
      if(actual==null) return false;
      if(!val) return true;
      if(wholeWord){
        const esc=val.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
        const re=new RegExp("^"+esc+"$", caseSensitive?"":"i");
        return re.test(String(actual));
      }
      return caseSensitive?String(actual).includes(val):String(actual).toLowerCase().includes(val.toLowerCase());
    }));
  }
  if(parts.length>1){
    return results.filter((item:any)=>{
      const target=JSON.stringify(item);
      return parts.every(w=>{
        if(wholeWord){
          const esc=w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
          const re=new RegExp("\\b"+esc+"\\b", caseSensitive?"":"i");
          return re.test(target);
        }
        return caseSensitive?target.includes(w):target.toLowerCase().includes(w.toLowerCase());
      });
    });
  }
  // single term — handle regex or substring, respect wholeWord/case
  try{
    if(useRegex){
      const flags=caseSensitive?"":"i";
      const pattern = fText.startsWith("/") && fText.endsWith("/") && fText.length>1 ? fText.slice(1,-1) : fText;
      const re=new RegExp(pattern, flags);
      return results.filter((item:any)=>re.test(JSON.stringify(item)));
    }
    const targetTerm=fText;
    if(wholeWord){
      const esc=targetTerm.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
      const re=new RegExp("\\b"+esc+"\\b", caseSensitive?"":"i");
      return results.filter((item:any)=>re.test(JSON.stringify(item)));
    }
    return results.filter((item:any)=>{
      const j=JSON.stringify(item);
      return caseSensitive?j.includes(targetTerm):j.toLowerCase().includes(targetTerm.toLowerCase());
    });
  }catch{
    return results.filter((item:any)=>JSON.stringify(item).toLowerCase().includes(fText.toLowerCase()));
  }
}

// Highlight query matches — reusable for both raw and card views
function hlText(text:string,query:string, opts?:{caseSensitive?:boolean,wholeWord?:boolean,useRegex?:boolean}):React.ReactNode{
  if(!query.trim()||text.length>400000) return text;
  const caseSensitive = !!opts?.caseSensitive;
  const wholeWord = !!opts?.wholeWord;
  const useRegex = !!opts?.useRegex;
  let re:RegExp;
  try{
    if(useRegex){
      const q = query.startsWith("/") && query.endsWith("/") && query.length>1 ? query.slice(1,-1) : query;
      re = new RegExp(q, caseSensitive?"g":"gi");
    }else{
      const isEq=query.includes("=");
      const terms=query.trim().split(/\s+/)
        .map(t=>isEq?t.slice(t.indexOf("=")+1):t)
        .filter(t=>t.length>0)
        .map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,"\\$&"));
      if(!terms.length) return text;
      const pat = terms.map(t=> wholeWord ? "\\b"+t+"\\b" : t ).join("|");
      re = new RegExp(pat, caseSensitive?"g":"gi");
    }
  }catch{
    try{re=new RegExp(query, caseSensitive?"g":"gi");}catch{return text;}
  }
  const nodes:React.ReactNode[]=[];
  let last=0,n=0,m:RegExpExecArray|null;
  re.lastIndex=0;
  // helper: convert a plain-text fragment into syntax-highlighted React nodes
  function syntaxNodes(s:string):React.ReactNode[]{
    const out:React.ReactNode[]=[];
    const tokenRe = /(\"(?:\\.|[^\"\\])*\"\s*:?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
    let li=0,mm:RegExpExecArray|null;
    while((mm=tokenRe.exec(s))!==null){
      if(mm.index>li) out.push(s.slice(li,mm.index));
      const tok=mm[0];
      if(/^\"/.test(tok)){
        if(/:\s*$/.test(tok)){
          out.push(<span key={out.length} style={{color:'#9cdcfe'}}>{tok}</span>);
        }else{
          out.push(<span key={out.length} style={{color:'#ce9178'}}>{tok}</span>);
        }
      }else if(/^(true|false|null)$/.test(tok)){
        out.push(<span key={out.length} style={{color:'#b5cea8'}}>{tok}</span>);
      }else{
        out.push(<span key={out.length} style={{color:'#b5cea8'}}>{tok}</span>);
      }
      li=mm.index+mm[0].length;
    }
    if(li<s.length) out.push(s.slice(li));
    return out;
  }

  while((m=re.exec(text))!==null&&n<2000){
    if(m.index>last) nodes.push(...syntaxNodes(text.slice(last,m.index)));
    nodes.push(<mark key={n} style={{background:'#0e639c',color:'#ffffff',padding:'0 1px'}}>{m[0]}</mark>);
    last=m.index+m[0].length;n++;
  }
  if(last<text.length) nodes.push(...syntaxNodes(text.slice(last)));
  return nodes.length?nodes:text;
}

// JSONEditor wrapper for React — view-only, searchable, collapsible
const JsonEditorViewer = React.forwardRef(function JsonEditorViewer({data}:{data:any;height?:number|string}, ref: any){
  const containerRef = React.useRef<HTMLDivElement|null>(null);
  const editorRef = React.useRef<any>(null);

  // Continuously enforce dark theme on CodeMirror DOM using MutationObserver.
  // style.setProperty(prop, val, 'important') sets inline !important which beats any stylesheet.
  useEffect(()=>{
    const c = containerRef.current; if(!c) return;
    const applyDark = ()=>{
      (c.querySelectorAll(
        '.CodeMirror,.CodeMirror-scroll,.CodeMirror-sizer,.CodeMirror-lines,.CodeMirror-code,.CodeMirror-wrap,.CodeMirror-vscrollbar,.CodeMirror-hscrollbar'
      ) as NodeListOf<HTMLElement>).forEach(el=>{
        el.style.setProperty('background','#1e1e1e','important');
        el.style.setProperty('color','#d4d4d4','important');
      });
      (c.querySelectorAll(
        '.CodeMirror-gutters,.CodeMirror-gutter,.CodeMirror-gutter-wrapper,.CodeMirror-gutter-elt'
      ) as NodeListOf<HTMLElement>).forEach(el=>{
        el.style.setProperty('background','#1e1e1e','important');
        el.style.setProperty('border-color','#2d2d2d','important');
      });
      (c.querySelectorAll('.CodeMirror-linenumber') as NodeListOf<HTMLElement>).forEach(el=>{
        el.style.setProperty('color','#858585','important');
      });
    };
    const obs = new MutationObserver(applyDark);
    obs.observe(c, {childList:true, subtree:true});
    return ()=>obs.disconnect();
  },[]);

  useEffect(()=>{
    let mounted = true;
    if(!containerRef.current) return;
    const opts = {
      mode: 'code',
      modes: ['code'],
      mainMenuBar: false,
      navigationBar: false,
      statusBar: false,
      search: false,
      sortObjectKeys: false,
    } as any;
    import('jsoneditor').then(mod=>{
      if(!mounted) return;
      const Ctor = (mod && ((mod as any).default || mod));
      try{
        editorRef.current = new Ctor(containerRef.current, opts);
        editorRef.current.set(data);
      }catch(e){
        console.warn('jsoneditor init failed',e);
      }
    }).catch(e=>{console.warn('jsoneditor import failed',e);});

    return ()=>{mounted=false;try{editorRef.current && editorRef.current.destroy();}catch{} editorRef.current=null;};
  }, []);

  useEffect(()=>{
    if(!editorRef.current) return;
    try{editorRef.current.update ? editorRef.current.update(data) : editorRef.current.set(data);}catch{try{editorRef.current.set(data)}catch{}}
  },[data]);

  React.useImperativeHandle(ref, ()=>({
    format: ()=>{try{editorRef.current && editorRef.current.format();}catch{}},
    compact: ()=>{try{editorRef.current && editorRef.current.compact();}catch{}},
    toggleMode: ()=>{ /* code-only, no-op */ }
  }),[data]);

  // theme overrides — VS Code dark+ palette
  const css = `
    /* ── base & font ──────────────────────────────────────────────────────── */
    .jsoneditor, .jsoneditor * {
      font-family: 'Cascadia Code', 'JetBrains Mono', 'Fira Code', Consolas, 'Courier New', monospace !important;
      font-size: 12.5px !important;
      line-height: 1.6 !important;
    }
    .jsoneditor {
      background: #1e1e1e !important;
      color: #d4d4d4 !important;
      border: 1px solid #2d2d2d !important;
      border-radius: 4px !important;
      box-shadow: none !important;
    }
    /* hide built-in menu bar & status bar */
    .jsoneditor .jsoneditor-menu,
    .jsoneditor .jsoneditor-statusbar,
    .jsoneditor .jsoneditor-buttons { display: none !important; }

    /* ── tree view ────────────────────────────────────────────────────────── */
    .jsoneditor .jsoneditor-tree,
    .jsoneditor .jsoneditor-outer,
    .jsoneditor .jsoneditor-treepath,
    .jsoneditor .jsoneditor-tree table,
    .jsoneditor .jsoneditor-tree td,
    .jsoneditor .jsoneditor-tree tr      { background: #1e1e1e !important; border-color: #2d2d2d !important; }
    .jsoneditor table.jsoneditor-tree    { background: #1e1e1e !important; }
    /* property keys */
    .jsoneditor .jsoneditor-field        { color: #9cdcfe !important; }
    /* string values */
    .jsoneditor .jsoneditor-value.jsoneditor-string  { color: #ce9178 !important; }
    /* number values */
    .jsoneditor .jsoneditor-value.jsoneditor-number  { color: #b5cea8 !important; }
    /* boolean */
    .jsoneditor .jsoneditor-value.jsoneditor-boolean { color: #569cd6 !important; }
    /* null */
    .jsoneditor .jsoneditor-value.jsoneditor-null    { color: #808080 !important; }
    /* other values */
    .jsoneditor .jsoneditor-value                    { color: #d4d4d4 !important; }
    /* expand/collapse triangles — keep them visible */
    .jsoneditor .jsoneditor-button       { color: #858585 !important; border: none !important; background: transparent !important; opacity: 1 !important; }
    /* row hover */
    .jsoneditor tr.jsoneditor-highlight td,
    .jsoneditor tr.jsoneditor-selected td  { background: #2a2d2e !important; }
    /* ellipsis / empty placeholder */
    .jsoneditor .jsoneditor-ellipsis     { color: #858585 !important; }
    .jsoneditor .jsoneditor-toggle       { color: #858585 !important; }
    /* connector lines */
    .jsoneditor .jsoneditor-connector svg line,
    .jsoneditor .jsoneditor-connector    { stroke: #3c3c3c !important; border-color: #3c3c3c !important; }

    /* ── code / CodeMirror view — high-specificity selectors to beat jsoneditor's own CSS ── */
    .jsoneditor .jsoneditor-code                              { background: #1e1e1e !important; }
    .jsoneditor .jsoneditor-code .CodeMirror,
    .jsoneditor .jsoneditor-code .CodeMirror-scroll           { background: #1e1e1e !important; color: #d4d4d4 !important; }
    .jsoneditor .jsoneditor-code .CodeMirror pre.CodeMirror-line,
    .jsoneditor .jsoneditor-code .CodeMirror pre.CodeMirror-line-like { background: transparent !important; color: #d4d4d4 !important; }
    .jsoneditor .jsoneditor-code .CodeMirror-gutters          { background: #1e1e1e !important; border-right: 1px solid #2d2d2d !important; }
    .jsoneditor .jsoneditor-code .CodeMirror-linenumber       { color: #858585 !important; min-width: 28px !important; padding-right: 8px !important; }
    .jsoneditor .jsoneditor-code .CodeMirror-activeline-background { background: #2a2d2e !important; }
    .jsoneditor .jsoneditor-code .CodeMirror-selected,
    .jsoneditor .jsoneditor-code .CodeMirror-focused .CodeMirror-selected { background: #264f78 !important; }
    .jsoneditor .jsoneditor-code .CodeMirror-cursor           { border-left: 1.5px solid #aeafad !important; }
    .jsoneditor .jsoneditor-code .CodeMirror-sizer,
    .jsoneditor .jsoneditor-code .CodeMirror-lines,
    .jsoneditor .jsoneditor-code .CodeMirror-code             { background: #1e1e1e !important; }

    /* ── JSON syntax tokens (CodeMirror JSON mode) ────────────────────────── */
    /* property keys  → light blue */
    .cm-property                       { color: #9cdcfe !important; }
    /* string values  → warm orange */
    .cm-string                         { color: #ce9178 !important; }
    /* numbers        → green */
    .cm-number                         { color: #b5cea8 !important; }
    /* true/false/null → blue keyword */
    .cm-atom                           { color: #569cd6 !important; }
    /* brackets, braces, colons, commas */
    .cm-punctuation, .cm-bracket       { color: #808080 !important; }
    /* error tokens */
    .cm-error                          { color: #f44747 !important; background: transparent !important; }

    /* search highlight */
    .CodeMirror-searching              { background: #613315 !important; color: #ffd700 !important; }
    .jsoneditor-search input           { background: #3c3c3c !important; color: #d4d4d4 !important; border: 1px solid #555 !important; border-radius: 3px !important; }
    .jsoneditor-search button          { background: transparent !important; color: #9cdcfe !important; border: none !important; }
  `;

  useEffect(()=>{
    // inject/update global style — always overwrite so latest rules win, never remove on unmount
    const id = 'aic-jsoneditor-theme';
    if(typeof document==='undefined') return;
    let s = document.getElementById(id) as HTMLStyleElement|null;
    if(!s){ s = document.createElement('style') as HTMLStyleElement; s.id = id; document.head.appendChild(s); }
    s.innerHTML = css;
    // no cleanup — theme must stay global even when component unmounts
  },[]);

  return (
    <div style={{display:'flex',flexDirection:'column',height:'100%',minHeight:0}}>
      <div ref={containerRef} style={{flex:1,minHeight:0,height:'100%',overflow:'auto',border:'none',borderRadius:0,background:'#0b1220'}} />
    </div>
  );
});

 

function RespViewer({inp,fetchNextPage,liveResp,running,progress, caseSensitive, wholeWord, useRegex}){
  const[raw,setRaw]=useState("");
  const[parsed,setParsed]=useState<any>(null);
  const[pErr,setPErr]=useState("");
  const[fText,setFText]=useState("");
  const[expIdx,setExpIdx]=useState<number|null>(null);
  const[showPaste,setShowPaste]=useState(false);
  const[viewMode,setViewMode]=useState<"cards"|"raw">("cards");
  const[showSug,setShowSug]=useState(false);
  const[sugIdx,setSugIdx]=useState(-1);
  const fRef=useRef<HTMLInputElement>(null);
  const sugListRef=useRef<HTMLDivElement>(null);
  const jeRef = useRef<any>(null);
  const active=liveResp||parsed;
  

  function tryParse(s:string){
    try{const d=JSON.parse(s);setParsed(d);setPErr("");}
    catch(e:any){setPErr("Invalid JSON: "+e.message);setParsed(null);}
  }
  // Stable results ref — prevents downstream useMemos from re-running on every render
  const results:any[]=React.useMemo(()=>Array.isArray(active)?active:(active?.result||[]),[active]);

  // Debounce: input updates instantly, filtering runs 250ms after typing stops
  const[debouncedFText,setDebouncedFText]=useState("");
  useEffect(()=>{
    const t=setTimeout(()=>setDebouncedFText(fText),250);
    return()=>clearTimeout(t);
  },[fText]);

  const filtered:any[]=React.useMemo(()=>applyFilter(debouncedFText,results,{caseSensitive,wholeWord,useRegex}),[debouncedFText,results,caseSensitive,wholeWord,useRegex]);

  const evCounts:Record<string,number>=React.useMemo(()=>results.reduce((a:Record<string,number>,item:any)=>{
    const n=(item.payload&&item.payload.eventName)||(item.eventName)||"—";
    a[n]=(a[n]||0)+1;return a;
  },{}),[results]);

  // Discover real paths from response sample + known catalog
  const discoveredPaths=React.useMemo(()=>{
    if(!results.length) return [] as string[];
    return [...new Set(results.slice(0,5).flatMap((item:any)=>extractPaths(item)))] as string[];
  },[results]);

  const allPaths=React.useMemo(()=>[
    ...new Set([...discoveredPaths,...FS.map(f=>f.path.replace(/^\//,"").replace(/\//g,"."))])
  ],[discoveredPaths]);

  function getSuggestions(){
    if(!fText.trim()||fText.length<1) return [] as {label:string;hint:string;insert:string}[];
    const parts=fText.split(/\s+/);
    const currentPart=parts[parts.length-1];
    if(!currentPart) return [];

    const eqIdx=currentPart.indexOf("=");
    if(eqIdx!==-1){
      // after "=", suggest unique values for the field
      const field=currentPart.slice(0,eqIdx);
      const valQ=currentPart.slice(eqIdx+1).toLowerCase();
      const vals=[...new Set(results.map((item:any)=>{
        const v=getNested(item,field);
        return v!=null?String(v):null;
      }).filter((v):v is string=>v!=null&&v.toLowerCase().includes(valQ)))].slice(0,10);
      const prefix=parts.slice(0,-1).join(" ")+(parts.length>1?" ":"");
      return vals.map(v=>({label:v,hint:field+"="+v,insert:prefix+field+"="+v}));
    }

    // suggest field paths
    const q=currentPart.toLowerCase();
    const prefix=parts.slice(0,-1).join(" ")+(parts.length>1?" ":"");
    return allPaths
      .filter(p=>p.toLowerCase().includes(q)&&p!==currentPart)
      .slice(0,10)
      .map(p=>({label:p,hint:"append = to filter by value, or press Enter to search",insert:prefix+p}));
  }

  const sugs=getSuggestions();

  function applySug(s:{insert:string}){
    setFText(s.insert);
    setShowSug(false);setSugIdx(-1);
    setTimeout(()=>fRef.current?.focus(),0);
  }

  function handleKeyDown(e:React.KeyboardEvent<HTMLInputElement>){
    if(e.key==="ArrowDown"){
      e.preventDefault();
      if(!showSug&&sugs.length>0){setShowSug(true);setSugIdx(0);return;}
      setSugIdx(i=>Math.min(i+1,sugs.length-1));
      return;
    }
    if(e.key==="ArrowUp"){e.preventDefault();setSugIdx(i=>Math.max(i-1,-1));return;}
    if(e.key==="Enter"&&sugIdx>=0){e.preventDefault();applySug(sugs[sugIdx]);return;}
    if(e.key==="Tab"&&showSug&&sugs.length>0){e.preventDefault();applySug(sugs[sugIdx>=0?sugIdx:0]);return;}
    if(e.key==="Escape"){
      if(showSug){setShowSug(false);setSugIdx(-1);}
      else setFText("");
      return;
    }
  }

  // Scroll highlighted suggestion into view
  useEffect(()=>{
    if(sugIdx>=0&&sugListRef.current){
      const el=sugListRef.current.children[sugIdx] as HTMLElement|undefined;
      el?.scrollIntoView({block:"nearest"});
    }
  },[sugIdx]);

  const hasCookie=active&&!Array.isArray(active)&&active.pagedResultsCookie;
  const pagesLoaded=active&&!Array.isArray(active)&&active._pagesLoaded;
  const activeCount=active&&!Array.isArray(active)&&active.resultCount!=null?active.resultCount:results.length;

  const isPending=fText!==debouncedFText;
  const isEqMode=fText.includes("=");
  const fValid=!isEqMode?(()=>{try{new RegExp(fText);return true;}catch{return false;}})():true;

  return(
    <div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>
      {/* ── top bar ── */}
      <div style={{padding:"8px 16px 5px",flexShrink:0}}>
        <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:5}}>
          {running?(
            <div style={{display:"flex",alignItems:"center",gap:8}}>
              <span style={{display:"inline-block",width:12,height:12,border:"2px solid #569cd6",borderTopColor:"transparent",borderRadius:"50%",animation:"spin 0.7s linear infinite"}}/>
              <span style={{fontSize:11,color:"#9cdcfe",fontWeight:600}}>Fetching page {progress?.page} · {progress?.fetched} results…</span>
            </div>
          ):(
            <div style={{display:"flex",alignItems:"center",gap:6}}>
              <Ic d={liveResp?I.play:I.inbox} sz={13} color="#4a5568"/>
              <span style={{fontSize:11,color:"#6b7280"}}>{liveResp?"Live results from Execute":"Paste AIC API response JSON"}</span>
            </div>
          )}
          <div style={{flex:1}}/>
          
          {active&&(
            <div style={{display:"flex",borderRadius:5,overflow:"hidden",border:"1px solid #2d3748",flexShrink:0}}>
              {([["cards","Cards",I.layers],["raw","Raw",I.eye]] as const).map(([m,l,ic])=>(
                <button key={m} onClick={()=>setViewMode(m)} style={{padding:"3px 10px",fontSize:11,fontWeight:600,border:"none",cursor:"pointer",background:viewMode===m?"#2b6cb0":"#1a202c",color:viewMode===m?"#fff":"#6b7280",display:"flex",alignItems:"center",gap:4}}>
                  <Ic d={ic} sz={11} color={viewMode===m?"#fff":"#6b7280"}/>{l}
                </button>
              ))}
            </div>
          )}
          {!liveResp&&<button onClick={()=>setShowPaste(p=>!p)} style={{display:"flex",alignItems:"center",gap:5,fontSize:10,padding:"3px 9px",borderRadius:5,border:"1px solid #1f2937",background:showPaste?"#1e3a5f":"none",color:showPaste?"#90cdf4":"#4a5568",cursor:"pointer"}}><Ic d={I.upload} sz={11} color={showPaste?"#90cdf4":"#4a5568"}/>{showPaste?"Hide":"Paste JSON"}</button>}
          {active&&<button onClick={()=>{setRaw("");setParsed(null);setFText("");setExpIdx(null);}} style={{display:"flex",alignItems:"center",gap:5,fontSize:10,padding:"3px 9px",borderRadius:5,border:"1px solid #1f2937",background:"none",color:"#4a5568",cursor:"pointer"}}><Ic d={I.x} sz={11} color="#4a5568"/>Clear</button>}
        </div>
        {!liveResp&&(showPaste||!parsed)&&<textarea value={raw} onChange={e=>{setRaw(e.target.value);tryParse(e.target.value);}} placeholder={"{\n  \"result\": [...]\n}"} style={{...inp("100%"),height:80,resize:"none",fontFamily:"monospace",fontSize:11,padding:"8px",lineHeight:1.5,marginBottom:4}}/>}
        {pErr&&<div style={{display:"flex",alignItems:"center",gap:6,fontSize:11,color:"#fc8181",marginBottom:4}}><Ic d={I.info} sz={12} color="#fc8181"/>{pErr}</div>}
      </div>

      {active&&<>
        {/* ── stats + event chips ── */}
        <div style={{padding:"0 16px 5px",flexShrink:0,display:"flex",gap:5,flexWrap:"wrap",alignItems:"center"}}>
          {([["total",activeCount,"#4ec9b0"],["loaded",results.length,"#9cdcfe"],["shown",filtered.length,"#dcdcaa"]] as const).map(([k,v,c])=>(
            <div key={k} style={{background:"#252526",border:"1px solid #3c3c3c",padding:"2px 8px",fontSize:11}}>
              <span style={{color:"#6d6d6d"}}>{k} </span><span style={{color:c,fontWeight:700}}>{v}</span>
            </div>
          ))}
          {pagesLoaded>1&&<div style={{background:"#252526",border:"1px solid #3c3c3c",padding:"2px 8px",fontSize:11}}><span style={{color:"#6d6d6d"}}>pages </span><span style={{color:"#9cdcfe",fontWeight:700}}>{pagesLoaded}</span></div>}
          {Object.entries(evCounts).slice(0,6).map(([n,c])=>(
            <button key={n} onClick={()=>{setFText(p=>p===n?"":n);setShowSug(false);setSugIdx(-1);}} style={{background:fText===n?"#0e639c":"#2d2d2d",border:"1px solid "+(fText===n?"#569cd6":"#3c3c3c"),padding:"2px 8px",fontSize:10,color:fText===n?"#fff":"#9cdcfe",cursor:"pointer",fontFamily:"monospace"}}>{n} <span style={{color:fText===n?"#cdd8e3":"#6d6d6d"}}>×{c as number}</span></button>
          ))}
          {hasCookie&&<>
            <div style={{background:"#252526",border:"1px solid #3c3c3c",padding:"2px 8px",fontSize:11,display:"flex",alignItems:"center",gap:8}}>
              <Ic d={I.link} sz={11} color="#9cdcfe"/>
              <span style={{color:"#6d6d6d"}}>cookie </span>
              <code style={{fontSize:10,color:"#d4d4d4",background:"#252526",padding:"2px 8px",border:"1px solid #3c3c3c",marginLeft:4}}>{active.pagedResultsCookie.slice(0,18)}…</code>
              <CopyBtn text={active.pagedResultsCookie}/>
            </div>
            <button onClick={fetchNextPage} style={{padding:"2px 10px",border:"none",background:"#0e639c",color:"#fff",fontWeight:700,cursor:"pointer",fontSize:11,display:"flex",alignItems:"center",gap:4}}><Ic d={I.chevR} sz={11} color="#fff"/>Next page</button>
          </>}
        </div>

        {/* ── unified smart filter ── */}
        <div style={{padding:"0 16px 6px",flexShrink:0}}>
          <div style={{position:"relative"}}>
            <span style={{position:"absolute",left:10,top:"50%",transform:"translateY(-50%)",pointerEvents:"none",zIndex:1}}><Ic d={I.search} sz={13} color="#4a5568"/></span>
            <input
              ref={fRef}
              value={fText}
              onChange={e=>{setFText(e.target.value);setShowSug(true);setSugIdx(-1);}}
              onFocus={()=>setShowSug(true)}
              onBlur={()=>setTimeout(()=>{setShowSug(false);setSugIdx(-1);},180)}
              onKeyDown={handleKeyDown}
              placeholder='Filter: plain text, regex (FAILED|ERROR), or field=value (payload.level=ERROR  payload.realm=/alpha)'
              style={{...inp("100%"),paddingLeft:32,paddingRight:fText?30:10,fontSize:12,borderRadius:8,borderColor:fText&&!fValid?"#fc8181":"#1f2937",fontFamily:"monospace"}}
            />
            {fText&&(
              <button onMouseDown={e=>{e.preventDefault();setFText("");setShowSug(false);fRef.current?.focus();}}
                style={{position:"absolute",right:8,top:"50%",transform:"translateY(-50%)",background:"none",border:"none",color:"#4a5568",cursor:"pointer",padding:2,display:"flex",alignItems:"center"}}>
                <Ic d={I.x} sz={13} color="#4a5568"/>
              </button>
            )}
            {showSug&&sugs.length>0&&(
              <div ref={sugListRef} style={{position:"absolute",top:"calc(100% + 2px)",left:0,right:0,background:"#252526",border:"1px solid #569cd6",zIndex:200,boxShadow:"0 8px 24px #0008",maxHeight:240,overflowY:"auto"}}>
                <div style={{padding:"4px 10px 3px",fontSize:10,color:"#6d6d6d",borderBottom:"1px solid #3c3c3c",display:"flex",alignItems:"center",gap:5}}>
                  <Ic d={I.info} sz={10} color="#6d6d6d"/>
                  <span>{fText.includes("=")?`values for "${fText.split(/\s+/).at(-1)!.split("=")[0]}"`:discoveredPaths.length>0?"Paths from response":"Known fields"}</span>
                  <span style={{marginLeft:"auto",color:"#3c3c3c"}}>↑↓ Tab/Enter Esc</span>
                </div>
                {sugs.map((s,i)=>(
                  <div key={i} onMouseDown={e=>{e.preventDefault();applySug(s);}}
                    style={{padding:"6px 12px",cursor:"pointer",borderBottom:"1px solid #2d2d2d",background:i===sugIdx?"#094771":"transparent",display:"flex",alignItems:"center",gap:10}}
                    onMouseEnter={()=>setSugIdx(i)}
                  >
                    <span style={{fontSize:12,color:i===sugIdx?"#9cdcfe":"#d4d4d4",fontFamily:"monospace",flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{s.label}</span>
                    <span style={{fontSize:10,color:"#6d6d6d",flexShrink:0,whiteSpace:"nowrap"}}>{s.hint}</span>
                    {i===sugIdx&&<span style={{fontSize:10,color:"#569cd6",flexShrink:0}}>↵</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
          {fText&&(
            <div style={{display:"flex",alignItems:"center",gap:8,marginTop:3}}>
              {!fValid&&<span style={{fontSize:10,color:"#f48771",display:"flex",alignItems:"center",gap:3}}><Ic d={I.info} sz={10} color="#f48771"/>invalid regex</span>}
              {isPending&&<span style={{fontSize:10,color:"#6d6d6d"}}>filtering…</span>}
              <span style={{fontSize:10,color:filtered.length===0?"#f48771":"#9cdcfe",fontWeight:600}}>{filtered.length} / {results.length} shown</span>
              {isEqMode&&<span style={{fontSize:10,color:"#6d6d6d"}}>field=value · space for more conditions</span>}
              {!isEqMode&&fValid&&<span style={{fontSize:10,color:"#6d6d6d"}}>{fText.split(/\s+/).length>1?"all-words":"regex"} mode</span>}
            </div>
          )}
        </div>

        {/* ── results: raw fills height, cards scrolls ── */}
        {viewMode==="raw" ? (
          /* RAW: strict flex column so JsonEditorViewer can stretch to 100% */
          <div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden",minHeight:0}}>
            {/* raw toolbar */}
            <div style={{flexShrink:0,display:"flex",alignItems:"center",justifyContent:"space-between",gap:8,padding:"5px 16px",background:"#0d1117",borderTop:"1px solid #1f2937"}}>
              <div style={{display:"flex",alignItems:"center",gap:6}}>
                <button onClick={()=>(jeRef.current as any)?.format?.()} style={{padding:"4px 9px",borderRadius:5,border:"1px solid #2d3748",background:"#1a202c",color:"#9cdcfe",cursor:"pointer",fontSize:11}}>Format</button>
                <button onClick={()=>(jeRef.current as any)?.compact?.()} style={{padding:"4px 9px",borderRadius:5,border:"1px solid #2d3748",background:"#1a202c",color:"#f6ad55",cursor:"pointer",fontSize:11}}>Compact</button>
              </div>
              <div style={{display:"flex",alignItems:"center",gap:8}}>
                {debouncedFText&&<span style={{fontSize:10,color:"#dcdcaa"}}>{filtered.length}/{results.length} matched</span>}
                {isPending&&<span style={{fontSize:10,color:"#4a5568"}}>filtering…</span>}
                <CopyBtn text={JSON.stringify(debouncedFText?{...active,result:filtered}:active,null,2)} label="Copy all"/>
              </div>
            </div>
            {/* editor takes all remaining vertical space */}
            <div style={{flex:1,minHeight:0,overflow:"hidden"}}>
              <JsonEditorViewer ref={jeRef} data={debouncedFText?{...active,result:filtered}:active} height="100%" />
            </div>
          </div>
        ) : (
          /* CARDS: simple scrollable list */
          <div style={{flex:1,overflowY:"auto",padding:"6px 16px 16px"}}>
            {filtered.length===0 && (
              <div style={{textAlign:"center",color:"#4a5568",marginTop:48,fontSize:13}}>
                {results.length>0?"No results match the filter":"No results"}
              </div>
            )}
            {filtered.map((item:any,i:number)=>{
              const p=item.payload||item;
              const isExp=expIdx===i;
              return(
                <div key={i} style={{background:"#111827",border:"1px solid "+(isExp?"#2b6cb0":"#1f2937"),borderRadius:6,marginBottom:3,overflow:"hidden"}}>
                  {/* card header row */}
                  <div
                    onClick={()=>setExpIdx(isExp?null:i)}
                    style={{padding:"5px 10px",cursor:"pointer",display:"flex",alignItems:"center",gap:8,userSelect:"none"}}
                    onMouseOver={e=>(e.currentTarget as HTMLElement).style.background="#1a1a2e"}
                    onMouseOut={e=>(e.currentTarget as HTMLElement).style.background="transparent"}
                  >
                    <span style={{fontSize:10,color:"#374151",flexShrink:0,minWidth:22,textAlign:"right",fontFamily:"monospace"}}>{i+1}</span>
                    <EvBadges item={item}/>
                    <div style={{display:"flex",alignItems:"center",gap:4,flexShrink:0}}>
                      <CopyBtn text={JSON.stringify(item,null,2)} label="copy"/>
                      <Ic d={isExp?I.chevU:I.chevD} sz={11} color="#4a5568"/>
                    </div>
                  </div>
                  {/* expanded detail */}
                  {isExp&&(
                    <div style={{borderTop:"1px solid #1f2937"}}>
                      {/* key fields strip */}
                      <div style={{padding:"5px 12px",background:"#0d1117",borderBottom:"1px solid #1f2937",display:"flex",gap:10,flexWrap:"wrap"}}>
                        {[["transactionId",p.transactionId],["trackingIds",Array.isArray(p.trackingIds)?p.trackingIds.join(", "):p.trackingIds],["trackingId",p.trackingId],["userId",p.userId],["objectId",p.objectId]].filter(([,v])=>v).map(([k,v])=>(
                          <div key={k} style={{fontSize:10}}><span style={{color:"#4a5568"}}>{k}: </span><span style={{color:"#90cdf4",fontFamily:"monospace"}}>{String(v).slice(0,90)}{String(v).length>90?"…":""}</span></div>
                        ))}
                        {p.entries?.[0]?.info&&Object.entries(p.entries[0].info).map(([k,v])=>(
                          <div key={k} style={{fontSize:10}}><span style={{color:"#4a5568"}}>{k}: </span><span style={{color:"#c586c0",fontFamily:"monospace"}}>{String(v)}</span></div>
                        ))}
                      </div>
                      {/* full payload */}
                      <pre style={{margin:0,padding:"10px 14px",fontSize:10,color:"#d4d4d4",whiteSpace:"pre-wrap",wordBreak:"break-all",maxHeight:360,overflowY:"auto",background:"#0a0e16",lineHeight:1.6}}>{hlText(JSON.stringify(p,null,2),debouncedFText,{caseSensitive,wholeWord,useRegex})}</pre>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </>}
    </div>
  );
}

// ── Composer nodes ─────────────────────────────────────────────────────────
let draggedFilter=null;
function DropZone({groupId,onDrop,isEmpty}){
  const[over,setOver]=useState(false);
  return<div onDragOver={e=>{e.preventDefault();e.stopPropagation();setOver(true);}} onDragLeave={()=>setOver(false)}
    onDrop={e=>{e.preventDefault();e.stopPropagation();setOver(false);if(draggedFilter)onDrop(groupId,draggedFilter);}}
    style={{border:"2px dashed "+(over?"#4299e1":isEmpty?"#2d3748":"#1f2937"),borderRadius:6,padding:isEmpty?"12px 10px":"4px 10px",background:over?"#1e3a5f22":"transparent",transition:"all .15s",textAlign:"center",fontSize:11,color:over?"#4299e1":isEmpty?"#4a5568":"#374151",marginTop:4}}>
    {over?"Drop here":isEmpty?"Drag · click ⊕ · or + condition":"+ drop more"}
  </div>;
}
function CondNode({node,onDelete,onUpdate,onMove,onExplain,isFirst,isLast}){
  const f=node.filter;
  const[ep,setEp]=useState(f.path||"");const[eo,setEo]=useState(f.op||"eq");const[ev,setEv]=useState(f.val??"");const[sug,setSug]=useState(false);
  const err=valCond({path:ep,op:eo,val:ev});
  const sugs=sug&&ep?FS.filter(s=>s.path.toLowerCase().includes(ep.toLowerCase())&&s.path!==ep).slice(0,8):[];
  function commit(p,o,v){const fp=p??ep;const fo=o??eo;const fv=fo==="pr"?"":(v??ev);const nv=!isNaN(fv)&&fv!==""?Number(fv):fv;onUpdate(node.id,n=>({...n,filter:{path:fp,op:fo,val:nv}}));}
  return<div style={{background:node.negated?"#2d1f2d":"#0d1117",border:"1px solid "+(err?"#744210":node.negated?"#553c7b":"#1f2937"),borderRadius:7,padding:"5px 8px",marginBottom:3}}>
    <div style={{display:"flex",alignItems:"center",gap:5}}>
      <span style={{color:"#374151",cursor:"grab",userSelect:"none",flexShrink:0}}>⠿</span>
      {node.negated&&<span style={{fontSize:9,color:"#f687b3",background:"#553c7b44",borderRadius:4,padding:"1px 4px",flexShrink:0}}>NOT</span>}
      <div style={{flex:2,position:"relative"}}>
        <input value={ep} onChange={e=>setEp(e.target.value)} onFocus={()=>setSug(true)} onBlur={()=>{setTimeout(()=>setSug(false),150);commit(ep,null,null);}}
          placeholder="/payload/..." style={{width:"100%",boxSizing:"border-box",background:"transparent",border:"none",borderBottom:"1px solid "+(err?"#744210":"#2d3748"),color:"#90cdf4",fontSize:11,padding:"2px 4px",outline:"none",fontFamily:"monospace"}}/>
        {sugs.length>0&&<div style={{position:"absolute",top:"100%",left:0,right:0,background:"#1a202c",border:"1px solid #4299e1",borderRadius:6,zIndex:100,boxShadow:"0 8px 24px #000c",maxHeight:260,overflowY:"auto"}}>
          {sugs.map(s=><div key={s.path} onMouseDown={()=>{setEp(s.path);setSug(false);commit(s.path,null,null);}}
            style={{padding:"6px 10px",cursor:"pointer",borderBottom:"1px solid #111827"}} onMouseOver={e=>e.currentTarget.style.background="#1e3a5f"} onMouseOut={e=>e.currentTarget.style.background="none"}>
            <div style={{display:"flex",alignItems:"center",gap:6}}>
              <span style={{fontSize:10,background:"#2d3748",color:"#718096",borderRadius:3,padding:"1px 5px",flexShrink:0}}>{s.group}</span>
              <span style={{fontSize:11,color:"#90cdf4",fontFamily:"monospace",flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{s.path}</span>
            </div>
            <div style={{fontSize:10,color:"#4a5568",marginTop:2}}>{s.hint}</div>
          </div>)}
        </div>}
      </div>
      <select value={eo} onChange={e=>{setEo(e.target.value);commit(null,e.target.value,null);}} style={{background:"#111827",border:"none",borderBottom:"1px solid "+(OP_COLORS[eo]||"#a0aec0"),color:OP_COLORS[eo]||"#a0aec0",fontSize:11,fontWeight:700,padding:"2px",cursor:"pointer",outline:"none",flexShrink:0}}>
        {OPS.map(o=><option key={o} value={o}>{o}</option>)}
      </select>
      {eo!=="pr"&&<input value={String(ev)} onChange={e=>setEv(e.target.value)} onBlur={()=>commit(null,null,ev)} placeholder="value" style={{flex:1,minWidth:40,background:"transparent",border:"none",borderBottom:"1px solid #2d3748",color:"#e2e8f0",fontSize:11,padding:"2px 4px",outline:"none"}}/>}
      {eo!=="pr"&&ev!==""&&!isNaN(ev)&&<span title="Numeric" style={{fontSize:9,color:"#9cdcfe",flexShrink:0}}>#</span>}
      {eo!=="pr"&&ev!==""&&isNaN(ev)&&<span title="String" style={{fontSize:9,color:"#f6ad55",flexShrink:0}}>"</span>}
      <button onClick={()=>onUpdate(node.id,n=>({...n,negated:!n.negated}))} style={{background:"none",border:"none",color:node.negated?"#f687b3":"#374151",cursor:"pointer",padding:"0 2px",flexShrink:0,fontSize:11}}>¬</button>
      <button onClick={()=>onExplain(node)} style={{background:"none",border:"none",color:"#4a5568",cursor:"pointer",padding:"0 2px",flexShrink:0}}><Ic d={I.info} sz={11} color="#4a5568"/></button>
      <div style={{display:"flex",flexDirection:"column",gap:1,flexShrink:0}}>
        <button onClick={()=>onMove(node.id,"up")} disabled={isFirst} style={{background:"none",border:"none",color:isFirst?"#1f2937":"#4a5568",cursor:isFirst?"default":"pointer",padding:0,lineHeight:1}}><Ic d={I.chevU} sz={10} color={isFirst?"#1f2937":"#4a5568"}/></button>
        <button onClick={()=>onMove(node.id,"down")} disabled={isLast} style={{background:"none",border:"none",color:isLast?"#1f2937":"#4a5568",cursor:isLast?"default":"pointer",padding:0,lineHeight:1}}><Ic d={I.chevD} sz={10} color={isLast?"#1f2937":"#4a5568"}/></button>
      </div>
      <button onClick={()=>onDelete(node.id)} style={{background:"none",border:"none",color:"#4a5568",cursor:"pointer",padding:"0 2px",flexShrink:0}}><Ic d={I.x} sz={12} color="#4a5568"/></button>
    </div>
    {err&&<div style={{fontSize:10,color:"#ed8936",marginTop:2,paddingLeft:20,display:"flex",alignItems:"center",gap:4}}><Ic d={I.info} sz={10} color="#ed8936"/>{err}</div>}
  </div>;
}
function GroupNode({node,onUpdate,onDelete,onDrop,onMove,onExplain,depth=0}){
  const col=GROUP_COLORS[depth%GROUP_COLORS.length];const isRoot=depth===0;
  return<div style={{borderLeft:"3px solid "+col.border,marginLeft:depth>0?18:0,paddingLeft:10,paddingTop:6,paddingBottom:8,background:col.bg,borderRadius:"0 8px 8px 0",marginBottom:6}}>
    <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:8}}>
      {node.negated&&<span style={{fontSize:9,color:"#f687b3",background:"#553c7b44",borderRadius:4,padding:"1px 5px"}}>NOT</span>}
      <button onClick={()=>onUpdate(node.id,n=>({...n,logic:n.logic==="and"?"or":"and"}))}
        style={{fontSize:10,fontWeight:800,padding:"2px 10px",borderRadius:10,border:"none",background:col.badge,color:"#fff",cursor:"pointer",letterSpacing:1,flexShrink:0}}>
        {node.logic.toUpperCase()}
      </button>
      <span style={{fontSize:10,color:"#374151"}}>toggle</span>
      {depth>0&&<span style={{fontSize:10,color:col.text,opacity:.5}}>depth {depth}</span>}
      <div style={{flex:1}}/>
      <button onClick={()=>onUpdate(node.id,n=>({...n,negated:!n.negated}))} style={{fontSize:10,padding:"2px 7px",borderRadius:4,border:"1px solid #553c7b",background:node.negated?"#553c7b44":"none",color:node.negated?"#f687b3":"#4a5568",cursor:"pointer"}}>¬ NOT</button>
      <button onClick={()=>onUpdate(node.id,n=>({...n,children:[...n.children,makeBlank()]}))} style={{fontSize:10,padding:"2px 8px",borderRadius:4,border:"1px solid "+col.border+"44",background:col.border+"11",color:col.text,cursor:"pointer",display:"flex",alignItems:"center",gap:4}}>
        <Ic d={I.plus} sz={10} color={col.text}/>condition
      </button>
      <button onClick={()=>onUpdate(node.id,n=>({...n,children:[...n.children,makeGroup("and")]}))} style={{fontSize:10,padding:"2px 8px",borderRadius:4,border:"1px dashed #374151",background:"none",color:"#6b7280",cursor:"pointer",display:"flex",alignItems:"center",gap:4}}>
        <Ic d={I.layers} sz={10} color="#6b7280"/>sub-group
      </button>
      {!isRoot&&<button onClick={()=>onDelete(node.id)} style={{background:"none",border:"none",color:"#4a5568",cursor:"pointer",padding:"0 4px"}}><Ic d={I.x} sz={13} color="#4a5568"/></button>}
    </div>
    {(node.children||[]).map((child,i)=><div key={child.id}>
      {i>0&&<div style={{fontSize:10,fontWeight:800,color:col.text,margin:"2px 0 2px 4px",userSelect:"none",opacity:.7}}>{node.logic.toUpperCase()}</div>}
      {child.type==="group"?<GroupNode node={child} onUpdate={onUpdate} onDelete={onDelete} onDrop={onDrop} onMove={onMove} onExplain={onExplain} depth={depth+1}/>:<CondNode node={child} onDelete={onDelete} onUpdate={onUpdate} onMove={onMove} onExplain={onExplain} isFirst={i===0} isLast={i===(node.children.length-1)}/>}
    </div>)}
    <DropZone groupId={node.id} onDrop={onDrop} isEmpty={(node.children||[]).length===0}/>
  </div>;
}

// ── AI ─────────────────────────────────────────────────────────────────────
const NOW_ISO=new Date().toISOString();
const SYS_PROMPT="You are an expert for Ping Identity AIC. Turn requests into CREST queryFilter + curl.\n\ncurl format:\ncurl -G \\\n  --request GET '<baseUrl>/monitoring/logs' \\\n  --header 'x-api-key: <KEY>' \\\n  --header 'x-api-secret: <SECRET>' \\\n  --data 'source=<source>' \\\n  --data '_pageSize=1000' \\\n  --data '_queryFilter=<urlencoded>'\n\nRules: use _pageSize (underscore); transactionId is a separate --data param; numeric values unquoted; string values double-quoted; real ISO-8601Z timestamps (now="+NOW_ISO+"); URL-encode _queryFilter.\n\nOutput exactly:\n### What I understood\n> summary\n\n### CREST queryFilter\n```\n<filter>\n```\n\n### Full curl command\n```bash\ncurl ...\n```\n\n### Notes\n(max 3 bullets, omit if none)";

function parseResp(text){
  const u=text.match(/###\s*What I understood[\s\S]*?>\s*(.+)/)?.[1]?.trim()||"";
  const fm=text.match(/###\s*CREST queryFilter[\s\S]*?```[\w]*\n([\s\S]*?)```/);
  const cm=text.match(/###\s*Full curl command[\s\S]*?```bash\n([\s\S]*?)```/);
  const nm=text.match(/###\s*Notes([\s\S]*?)(?=###|$)/);
  const notes=(nm?.[1]?.trim()||"").split(/\n[-•*]\s+/).map(s=>s.trim()).filter(Boolean);
  return{understood:u,filter:fm?.[1]?.trim()||"",curl:cm?.[1]?.trim()||"",notes,raw:text};
}
async function callAI(messages,system){
  const res=await fetch("https://api.anthropic.com/v1/messages",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({model:"claude-sonnet-4-20250514",max_tokens:1000,system,messages})});
  const data=await res.json();return data.content?.map(b=>b.text||"").join("")||"No response.";
}

function TopBar({baseUrl,onBaseUrl,showSaveLoad,onSaves,histCount,showHistory,onHistory,showConfig,onHeaders,hasHeaders, caseSensitive, setCaseSensitive, wholeWord, setWholeWord, useRegex, setUseRegex}) {
  const activeSaves = showSaveLoad;
  const activeHist  = showHistory;
  const activeHdr   = showConfig;
  const cSaves  = activeSaves ? "#90cdf4" : "#6b7280";
  const bgSaves = activeSaves ? "#1e3a5f" : "#1a202c";
  const bSaves  = activeSaves ? "#4299e1" : "#1f2937";
  const cHist   = activeHist  ? "#90cdf4" : "#6b7280";
  const bgHist  = activeHist  ? "#1e3a5f" : "#1a202c";
  const bHist   = activeHist  ? "#4299e1" : "#1f2937";
  const cHdr    = activeHdr   ? "#90cdf4" : "#6b7280";
  const bgHdr   = activeHdr   ? "#1e3a5f" : "#1a202c";
  const bHdr    = activeHdr   ? "#4299e1" : "#1f2937";
  return (
    <div style={{position:"fixed",top:0,left:0,right:0,zIndex:50,background:"#111827",borderBottom:"1px solid #1f2937",padding:"0 16px",display:"flex",alignItems:"center",gap:10,height:52,flexShrink:0,boxSizing:"border-box"}}>
      <div style={{background:"linear-gradient(135deg,#4299e1,#805ad5)",borderRadius:8,width:28,height:28,display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0}}>
        <Ic d={I.search} sz={14} color="#fff"/>
      </div>
      <span style={{fontWeight:700,fontSize:14,lineHeight:1.2,color:"#d4d4d4",whiteSpace:"nowrap",display:"inline-flex",alignItems:"center"}}>AIC CREST Query Builder</span>
      <div style={{flex:1}}/>
      <span style={{fontSize:11,color:"#4a5568"}}>Base URL</span>
      <input style={{background:"#0d1117",border:"1px solid #1f2937",borderRadius:6,color:"#e2e8f0",padding:"6px 10px",fontSize:12,width:260,boxSizing:"border-box",outline:"none"}} placeholder="https://openam-xxx.id.forgerock.io" value={baseUrl} onChange={e=>onBaseUrl(e.target.value)}/>
      <button onClick={onSaves} style={{display:"flex",alignItems:"center",gap:5,fontSize:11,padding:"5px 11px",borderRadius:6,border:"1px solid "+bSaves,background:bgSaves,color:cSaves,cursor:"pointer",whiteSpace:"nowrap"}}>
        <Ic d={I.bookmark} sz={13} color={cSaves}/>Saves
      </button>
      <button onClick={onHistory} style={{display:"flex",alignItems:"center",gap:5,fontSize:11,padding:"5px 11px",borderRadius:6,border:"1px solid "+bHist,background:bgHist,color:cHist,cursor:"pointer",whiteSpace:"nowrap"}}>
        <Ic d={I.clock} sz={13} color={cHist}/>History{histCount>0&&<span style={{fontSize:9,background:"#2b6cb0",color:"#90cdf4",borderRadius:8,padding:"1px 5px",minWidth:14,textAlign:"center"}}>{histCount}</span>}
      </button>
      <button onClick={onHeaders} style={{display:"flex",alignItems:"center",gap:5,fontSize:11,padding:"5px 11px",borderRadius:6,border:"1px solid "+bHdr,background:bgHdr,color:cHdr,cursor:"pointer",whiteSpace:"nowrap"}}>
        <Ic d={I.gear} sz={13} color={cHdr}/>Headers{hasHeaders ? <span style={{color:"#9cdcfe",fontSize:8}}>●</span> : null}
      </button>
      <div style={{display:"flex",alignItems:"center",gap:6,marginLeft:8}}>
        <button title="Whole word" onClick={()=>{const nv=!wholeWord;setWholeWord?.(nv);localStorage.setItem('f-whole',nv? 'true':'false');}} style={{padding:'5px 7px',border:'1px solid #3c3c3c',background:wholeWord? '#094771':'transparent',color:wholeWord? '#9cdcfe':'#6b7280',cursor:'pointer'}} aria-pressed={wholeWord}>W</button>
        <button title="Case sensitive" onClick={()=>{const nv=!caseSensitive;setCaseSensitive?.(nv);localStorage.setItem('f-case',nv? 'true':'false');}} style={{padding:'5px 7px',border:'1px solid #3c3c3c',background:caseSensitive? '#094771':'transparent',color:caseSensitive? '#9cdcfe':'#6b7280',cursor:'pointer'}} aria-pressed={caseSensitive}>Aa</button>
        <button title="Use regex" onClick={()=>{const nv=!useRegex;setUseRegex?.(nv);localStorage.setItem('f-regex',nv? 'true':'false');}} style={{padding:'5px 7px',border:'1px solid #3c3c3c',background:useRegex? '#094771':'transparent',color:useRegex? '#9cdcfe':'#6b7280',cursor:'pointer'}} aria-pressed={useRegex}>.*</button>
      </div>
    </div>
  );
}

// ── App ────────────────────────────────────────────────────────────────────
export default function App(){
  const[baseUrl,setBU]=useState("");const[apiKey,setAK]=useState("");const[apiSecret,setAS]=useState("");
  const[customHeaders,setCH]=useState([]);const[showConfig,setSC]=useState(false);
  const[source,setSrc]=useState("am-authentication");const[pageSize,setPS]=useState("1000");
  const[beginTime,setBT]=useState("");const[endTime,setET]=useState("");const[timePreset,setTP]=useState("");
  const[txId,setTxId]=useState("");const[pagedCookie,setPCookie]=useState("");const[fields,setFields]=useState("");const[useTail,setUT]=useState(false);
  const[search,setSearch]=useState("");const[openGroups,setOG]=useState({});
  const[favorites,setFavs]=useState([]);const[recentFilters,setRecent]=useState([]);const[customFilters,setCF]=useState([]);
  const[showAddCustom,setShowAC]=useState(false);
  const[ncLabel,setNcLabel]=useState("");const[ncPath,setNcPath]=useState("");const[ncOp,setNcOp]=useState("eq");const[ncVal,setNcVal]=useState("");
  const [rootGroup,setRG] = useState<Group>(() => makeGroup("and"));
  const[importStr,setIS]=useState("");const[showImport,setShowI]=useState(false);
  const[explainResult,setER]=useState(null);const[explaining,setExpl]=useState(false);
  const[activeTab,setTab]=useState("chat");
  const[input,setInput]=useState("");const[messages,setMsgs]=useState([]);const[loading,setLoading]=useState(false);const[history,setHist]=useState([]);
  const[liveResp,setLiveResp]=useState(null);
  const[showSaveLoad,setShowSL]=useState(false);
  const[queryHistory,setQH]=useState([]);const[showHistory,setShowH]=useState(false);
  const bottomRef=useRef(null);const chatInputRef=useRef(null);
  
  // Global filter option toggles (persisted)
  const [caseSensitive, setCaseSensitive] = useState<boolean>(()=>{try{return localStorage.getItem('f-case')==='true'}catch{return false}});
  const [wholeWord, setWholeWord] = useState<boolean>(()=>{try{return localStorage.getItem('f-whole')==='true'}catch{return false}});
  const [useRegex, setUseRegex] = useState<boolean>(()=>{try{return localStorage.getItem('f-regex')==='true'}catch{return false}});

  useEffect(()=>{bottomRef.current?.scrollIntoView({behavior:"smooth"});},[messages,loading]);
  useEffect(()=>{if(!timePreset)return;const r=resolveTR(timePreset);if(r){setBT(r.beginTime);setET(r.endTime);}},[timePreset]);
  useEffect(()=>{function h(e){if((e.metaKey||e.ctrlKey)&&e.key==="k"){e.preventDefault();chatInputRef.current?.focus();setTab("chat");}}window.addEventListener("keydown",h);return()=>window.removeEventListener("keydown",h);},[]);

  const cFilter=renderNode(rootGroup);
  const cCurl=bldCurl(baseUrl,apiKey,apiSecret,customHeaders,cFilter,source,pageSize,beginTime,endTime,txId,pagedCookie,fields,useTail);
  const cUrl=bldUrl(baseUrl,cFilter,source,pageSize,beginTime,endTime,txId,pagedCookie,fields,useTail);
  const hasHeaders=apiKey||apiSecret||customHeaders.length>0;
  const timeOk=valIso(beginTime)&&valIso(endTime);

  const{execute,abort,running,progress}=useExec({baseUrl,apiKey,apiSecret,customHeaders,source,pageSize,beginTime,endTime,txId,fields,useTail,setTab,setLiveResp});

  const hUpdate=useCallback((id,fn)=>setRG(r=>tUpd(r,id,fn)),[]);
  const hDelete=useCallback((id)=>setRG(r=>tDel(r,id)),[]);
  const hDrop=useCallback((gid,f)=>setRG(r=>tIns(r,gid,makeCond(f))),[]);
  const hMove=useCallback((id,dir)=>setRG(r=>tMov(r,id,dir)),[]);

  async function hExplain(node){setExpl(true);setER(null);const fs=renderNode(node);
    try{const raw=await callAI([{role:"user",content:"Explain this AIC CREST filter in 2-3 plain-English sentences. What events does it match? Filter: "+fs}],"You are a Ping Identity AIC expert. Be concise.");setER({filter:fs,explanation:raw});}
    catch(e){setER({filter:fs,explanation:"Error: "+e.message});}setExpl(false);}

  function addToComposer(f){setRG(r=>({...r,children:[...r.children,makeCond(f)]}));setRecent(p=>[f,...p.filter(x=>x.label!==f.label)].slice(0,8));setTab("composer");}
  function toggleFav(f){setFavs(p=>p.find(x=>x.label===f.label)?p.filter(x=>x.label!==f.label):[f,...p]);}
  function isFav(f){return favorites.some(x=>x.label===f.label);}
  function sendSingle(f){setRecent(p=>[f,...p.filter(x=>x.label!==f.label)].slice(0,8));const str=f.op==="pr"?f.path+" pr":f.path+" "+f.op+" "+fmtVal(f.op,f.val);send("Build curl for: "+str);setTab("chat");}
  function importFilter(){try{setRG(parseFilter(importStr));setShowI(false);setIS("");}catch(e){alert("Could not parse: "+e.message);}}
  function addCustom(){if(!ncLabel||!ncPath)return;setCF(p=>[...p,{label:ncLabel,path:ncPath,op:ncOp,val:ncVal,custom:true}]);setShowAC(false);setNcLabel("");setNcPath("");setNcOp("eq");setNcVal("");}
  function exportShell(){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["#!/bin/bash\n# AIC Query "+new Date().toISOString()+"\n"+cCurl],{type:"text/plain"}));a.download="aic_query.sh";a.click();}
  function exportPostman(){const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([bldPostman(baseUrl,apiKey,apiSecret,customHeaders,cFilter,source,pageSize,beginTime,endTime,txId)],{type:"application/json"}));a.download="aic_query_postman.json";a.click();}
  function fetchNextPage(){if(!liveResp?.pagedResultsCookie)return;setPCookie(liveResp.pagedResultsCookie);send("Build curl with _pagedResultsCookie="+liveResp.pagedResultsCookie+" for filter: "+cFilter);setTab("chat");}
  const curState=()=>({filter:cFilter,rootGroup,baseUrl,source,pageSize,beginTime,endTime,txId,fields,useTail,customHeaders,apiKey,apiSecret});
  function loadState(s){if(s.rootGroup)setRG(s.rootGroup);if(s.baseUrl)setBU(s.baseUrl);if(s.source)setSrc(s.source);if(s.pageSize)setPS(s.pageSize);if(s.beginTime)setBT(s.beginTime);if(s.endTime)setET(s.endTime);if(s.txId)setTxId(s.txId);if(s.fields)setFields(s.fields);if(s.useTail!==undefined)setUT(s.useTail);if(s.customHeaders)setCH(s.customHeaders);if(s.apiKey)setAK(s.apiKey);if(s.apiSecret)setAS(s.apiSecret);setTab("composer");}

  async function send(text){
    if(!text.trim()||loading)return;
    setMsgs(p=>[...p,{role:"user",text}]);setInput("");setLoading(true);
    const creds=[baseUrl&&"baseUrl="+baseUrl,apiKey&&"x-api-key="+apiKey,apiSecret&&"x-api-secret="+apiSecret].filter(Boolean);
    const ctx=creds.length?"\n\n[Use: "+creds.join(", ")+", source="+source+", _pageSize="+pageSize+(beginTime?", beginTime="+beginTime:"")+(endTime?", endTime="+endTime:"")+(txId?", transactionId="+txId:"")+"]":"";
    const nh=[...history,{role:"user",content:text+ctx}];
    try{const raw=await callAI(nh,SYS_PROMPT);const parsed=parseResp(raw);setMsgs(p=>[...p,{role:"assistant",parsed,raw}]);setHist([...nh,{role:"assistant",content:raw}]);if(parsed.filter)setQH(p=>[{filter:parsed.filter,curl:parsed.curl,ts:new Date().toLocaleTimeString()},...p].slice(0,20));}
    catch(e){setMsgs(p=>[...p,{role:"assistant",parsed:null,raw:"Error: "+e.message}]);}
    setLoading(false);
  }

  const inp = (w?: string|number): React.CSSProperties => ({
    background: "#1e1e1e",
    border: "1px solid #3c3c3c",
    color: "#d4d4d4",
    padding: "6px 10px",
    fontSize: 12,
    width: w || "100%",
    boxSizing: "border-box" as React.CSSProperties['boxSizing'],
    outline: "none"
  });
  const filteredCatalog: any[] = [
    ...(favorites.length>0?[{category:"Favorites",icon:"⭐",filters:favorites,special:true}]:[]),
    ...(recentFilters.length>0?[{category:"Recent",icon:"🕐",filters:recentFilters,special:true}]:[]),
    ...(customFilters.length>0?[{category:"Custom",icon:"🔧",filters:customFilters,special:true}]:[]),
    ...CATALOG.map(g=>({...g,filters:search?g.filters.filter(f=>f.label.toLowerCase().includes(search.toLowerCase())):g.filters})).filter(g=>g.filters.length>0)
  ];
  const encodedFilter=cFilter?urlEnc(cFilter):"";

  return(
    <div style={{height:"100vh",paddingTop:52,background:"#0a0e16",color:"#e2e8f0",fontFamily:"'Inter',sans-serif",display:"flex",flexDirection:"column",overflow:"hidden",boxSizing:"border-box"}}>
      {showSaveLoad&&<SaveModal onClose={()=>setShowSL(false)} onLoad={loadState} currentState={curState()}/>}

      {/* Top bar */}
      <TopBar
        baseUrl={baseUrl} onBaseUrl={setBU}
        showSaveLoad={showSaveLoad} onSaves={()=>setShowSL(p=>!p)}
        histCount={queryHistory.length} showHistory={showHistory} onHistory={()=>setShowH(p=>!p)}
        showConfig={showConfig} onHeaders={()=>setSC(p=>!p)} hasHeaders={!!hasHeaders}
        caseSensitive={caseSensitive} setCaseSensitive={setCaseSensitive}
        wholeWord={wholeWord} setWholeWord={setWholeWord}
        useRegex={useRegex} setUseRegex={setUseRegex}
      />

      {/* Headers drawer */}
      {showConfig&&<div style={{background:"#0f1623",borderBottom:"1px solid #1f2937",padding:"10px 16px",flexShrink:0}}>
        <div style={{fontSize:10,color:"#4a5568",fontWeight:700,textTransform:"uppercase",letterSpacing:1,marginBottom:8}}>Request Headers</div>
        <div style={{display:"flex",flexWrap:"wrap",gap:8,alignItems:"center"}}>
          {[{label:"x-api-key",val:apiKey,set:setAK,type:"text",w:220},{label:"x-api-secret",val:apiSecret,set:setAS,type:"password",w:260}].map(h=>(
            <div key={h.label} style={{display:"flex",alignItems:"center",gap:6,background:"#1a202c",border:"1px solid #1f2937",borderRadius:8,padding:"5px 10px"}}>
              <span style={{fontSize:11,color:"#6b7280",whiteSpace:"nowrap",fontFamily:"monospace"}}>{h.label}</span>
              <span style={{color:"#374151"}}>:</span>
              <input style={{...inp(h.w),border:"none",background:"transparent",padding:"0 4px"}} type={h.type} placeholder="value" value={h.val} onChange={e=>h.set(e.target.value)}/>
            </div>
          ))}
          {customHeaders.map((h,i)=>(
            <div key={i} style={{display:"flex",alignItems:"center",gap:4,background:"#1a202c",border:"1px solid #1f2937",borderRadius:8,padding:"5px 10px"}}>
              <input style={{...inp(120),border:"none",background:"transparent",fontFamily:"monospace"}} placeholder="header-name" value={h.key} onChange={e=>{const n=customHeaders.map((x,j)=>j===i?{...x,key:e.target.value}:x);setCH(n);}}/>
              <span style={{color:"#374151"}}>:</span>
              <input style={{...inp(130),border:"none",background:"transparent"}} placeholder="value" value={h.value} onChange={e=>{const n=customHeaders.map((x,j)=>j===i?{...x,value:e.target.value}:x);setCH(n);}}/>
              <button onClick={()=>setCH(customHeaders.filter((_,j)=>j!==i))} style={{background:"none",border:"none",color:"#4a5568",cursor:"pointer",padding:0}}><Ic d={I.x} sz={13} color="#4a5568"/></button>
            </div>
          ))}
          <button onClick={()=>setCH([...customHeaders,{key:"",value:""}])} style={{display:"flex",alignItems:"center",gap:5,fontSize:11,padding:"6px 12px",borderRadius:8,border:"1px dashed #1f2937",background:"none",color:"#4a5568",cursor:"pointer"}}>
            <Ic d={I.plus} sz={11} color="#4a5568"/>header
          </button>
        </div>
      </div>}

      {/* History drawer */}
      {showHistory&&<div style={{background:"#0f1623",borderBottom:"1px solid #1f2937",padding:"10px 16px",flexShrink:0,maxHeight:160,overflowY:"auto"}}>
        <div style={{fontSize:10,color:"#4a5568",fontWeight:700,textTransform:"uppercase",letterSpacing:1,marginBottom:6}}>Query History</div>
        {queryHistory.length===0?<div style={{fontSize:11,color:"#374151"}}>No history yet</div>:
          queryHistory.map((q,i)=><div key={i} style={{display:"flex",alignItems:"center",gap:8,marginBottom:3,padding:"4px 8px",background:"#1a202c",borderRadius:6}}>
            <span style={{fontSize:10,color:"#4a5568",flexShrink:0}}>{q.ts}</span>
            <span style={{fontSize:11,color:"#9cdcfe",fontFamily:"monospace",flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{q.filter}</span>
            <button onClick={()=>{send("Build curl for this exact queryFilter: "+q.filter);setShowH(false);setTab("chat");}} style={{display:"flex",alignItems:"center",gap:4,fontSize:10,padding:"1px 7px",borderRadius:4,border:"1px solid #2d3748",background:"#1f2937",color:"#a0aec0",cursor:"pointer",flexShrink:0}}>
              <Ic d={I.refresh} sz={10} color="#a0aec0"/>Re-run
            </button>
            <CopyBtn text={q.curl} label="curl"/>
          </div>)}
      </div>}

      {/* Params bar */}
      {/* Params bar — single row */}
      <div style={{background:"#0d1117",borderBottom:"1px solid #1f2937",padding:"5px 16px",flexShrink:0,display:"flex",alignItems:"center",gap:6,minWidth:0,overflow:"hidden"}}>
        {/* Source */}
        <Ic d={I.layers} sz={12} color="#4a5568" st={{flexShrink:0}}/>
        <select value={source} onChange={e=>setSrc(e.target.value)} style={{background:"#111827",border:"1px solid #1f2937",borderRadius:6,color:"#90cdf4",fontSize:11,padding:"3px 6px",cursor:"pointer",outline:"none",flexShrink:0}}>
          {SOURCES.map(s=><option key={s} value={s}>{s}</option>)}
        </select>
        <button onClick={()=>send("Build a match-all curl for source "+source)} title="Match all for this source" style={{display:"flex",alignItems:"center",gap:3,fontSize:10,padding:"3px 7px",borderRadius:5,border:"1px solid #2d3748",background:"#1a202c",color:"#a0aec0",cursor:"pointer",flexShrink:0}}>
          <Ic d={I.grid} sz={10} color="#a0aec0"/>all
        </button>

        <div style={{width:1,height:16,background:"#2d3748",flexShrink:0}}/>

        {/* pageSize */}
        <span style={{fontSize:10,color:"#6b7280",whiteSpace:"nowrap",flexShrink:0}}>pg</span>
        <input title="_pageSize" style={{background:"#111827",border:"1px solid #1f2937",borderRadius:5,color:"#e2e8f0",padding:"3px 5px",fontSize:11,width:52,outline:"none",boxSizing:"border-box" as React.CSSProperties["boxSizing"],flexShrink:0}} value={pageSize} onChange={e=>setPS(e.target.value)}/>

        <div style={{width:1,height:16,background:"#2d3748",flexShrink:0}}/>

        {/* Time preset */}
        <Ic d={I.clock} sz={12} color="#4a5568" st={{flexShrink:0}}/>
        <select value={timePreset} onChange={e=>setTP(e.target.value)} style={{background:"#111827",border:"1px solid #1f2937",borderRadius:5,color:timePreset?"#f6ad55":"#6b7280",fontSize:11,padding:"3px 5px",cursor:"pointer",outline:"none",flexShrink:0}}>
          <option value="">Preset…</option>
          {TIME_PRESETS.map(t=><option key={t} value={t}>{t}</option>)}
        </select>

        {/* Begin / End datetime pickers */}
        <IsoInput label="Begin" value={beginTime} onChange={v=>{setBT(v);setTP("");}}/>
        <span style={{fontSize:11,color:"#374151",flexShrink:0}}>→</span>
        <IsoInput label="End" value={endTime} onChange={v=>{setET(v);setTP("");}}/>
        {(beginTime||endTime)&&(
          <button onClick={()=>{setBT("");setET("");setTP("");}} title="Clear time range" style={{display:"flex",alignItems:"center",gap:3,fontSize:10,padding:"3px 7px",borderRadius:5,border:"1px solid #374151",background:"none",color:"#4a5568",cursor:"pointer",flexShrink:0}}>
            <Ic d={I.x} sz={10} color="#4a5568"/>time
          </button>
        )}
        {!timeOk&&(beginTime||endTime)&&<Ic d={I.info} sz={12} color="#fc8181" st={{flexShrink:0}}/>}

        <div style={{width:1,height:16,background:"#2d3748",flexShrink:0}}/>

        {/* txId */}
        <Ic d={I.link} sz={12} color="#4a5568" st={{flexShrink:0}}/>
        <input style={{background:"#111827",border:"1px solid #1f2937",borderRadius:5,color:"#e2e8f0",padding:"3px 6px",fontSize:11,width:120,outline:"none",boxSizing:"border-box" as React.CSSProperties["boxSizing"],flexShrink:1,minWidth:60}} placeholder="transactionId" value={txId} onChange={e=>setTxId(e.target.value)}/>

        {/* fields */}
        <Ic d={I.filter} sz={12} color="#4a5568" st={{flexShrink:0}}/>
        <input style={{background:"#111827",border:"1px solid #1f2937",borderRadius:5,color:"#e2e8f0",padding:"3px 6px",fontSize:11,width:110,outline:"none",boxSizing:"border-box" as React.CSSProperties["boxSizing"],flexShrink:1,minWidth:50}} placeholder="_fields" value={fields} onChange={e=>setFields(e.target.value)}/>

        <div style={{flex:1}}/>

        {/* Tail */}
        <label title="Switch to /tail endpoint" style={{display:"flex",alignItems:"center",gap:4,fontSize:11,color:useTail?"#9cdcfe":"#6b7280",cursor:"pointer",background:useTail?"#0a2a3a":"none",border:"1px solid "+(useTail?"#134b63":"#1f2937"),borderRadius:5,padding:"3px 7px",flexShrink:0}}>
          <input type="checkbox" checked={useTail} onChange={e=>setUT(e.target.checked)} style={{accentColor:"#38a169",margin:0}}/>
          <Ic d={I.refresh} sz={11} color={useTail?"#9cdcfe":"#6b7280"}/>Tail
        </label>
      </div>

      {/* Body */}
      <div style={{flex:1,display:"flex",overflow:"hidden"}}>
        {/* Sidebar */}
        <div style={{width:260,flexShrink:0,borderRight:"1px solid #1f2937",display:"flex",flexDirection:"column",background:"#0a0e16",height:"100%",boxSizing:"border-box"}}>
          <div style={{padding:"8px 10px",borderBottom:"1px solid #1f2937",flexShrink:0}}>
            <div style={{position:"relative"}}>
              <span style={{position:"absolute",left:8,top:"50%",transform:"translateY(-50%)",pointerEvents:"none"}}><Ic d={I.search} sz={12} color="#4a5568"/></span>
              <input style={{...inp("100%"),paddingLeft:26,borderRadius:20}} placeholder="Search filters…" value={search} onChange={e=>setSearch(e.target.value)}/>
            </div>
          </div>
          <div style={{flex:1,overflowY:"auto"}}>
            {filteredCatalog.map(g=>(
              <div key={g.category}>
                <button onClick={()=>setOG(p=>({...p,[g.category]:!p[g.category]}))} style={{width:"100%",textAlign:"left",background:"none",border:"none",borderBottom:"1px solid #111827",padding:"7px 10px",cursor:"pointer",display:"flex",alignItems:"center",gap:6}}>
                  <span style={{fontSize:13}}>{g.icon}</span>
                  <span style={{flex:1,fontSize:11,fontWeight:600,color:"#9ca3af"}}>{g.category}</span>
                  <span style={{fontSize:10,color:"#374151",background:"#111827",borderRadius:8,padding:"0 5px"}}>{g.filters.length}</span>
                  <Ic d={openGroups[g.category]?I.chevU:I.chevD} sz={10} color="#374151"/>
                </button>
                {(openGroups[g.category]||search||g.special)&&g.filters.map((f,i)=>(
                  <div key={i} draggable onDragStart={e=>{draggedFilter=f;e.dataTransfer.effectAllowed="copy";}} onDragEnd={()=>{draggedFilter=null;}}
                    style={{display:"flex",alignItems:"center",borderBottom:"1px solid #0d1117",userSelect:"none"}} onMouseOver={e=>e.currentTarget.style.background="#111827"} onMouseOut={e=>e.currentTarget.style.background="none"}>
                    <button onClick={()=>toggleFav(f)} style={{width:22,background:"none",border:"none",color:isFav(f)?"#f6e05e":"#2d3748",cursor:"pointer",fontSize:12,padding:0,flexShrink:0}}>★</button>
                    <span style={{width:18,textAlign:"center",flexShrink:0,cursor:"grab"}}><Ic d={I.layers} sz={11} color="#2d3748"/></span>
                    <span style={{flex:1,padding:"5px 4px",fontSize:11,color:"#6b7280",fontFamily:"monospace",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",cursor:"pointer"}} onClick={()=>activeTab==="composer"?addToComposer(f):sendSingle(f)}>{f.label}</span>
                    <span style={{fontSize:10,color:"#374151",paddingRight:6,flexShrink:0}}>{activeTab==="composer"?"⊕":"▶"}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div style={{borderTop:"1px solid #1f2937",padding:"8px 10px",flexShrink:0}}>
            {showAddCustom?(
              <div style={{display:"flex",flexDirection:"column",gap:4}}>
                <input style={{...inp("100%")}} placeholder="Label" value={ncLabel} onChange={e=>setNcLabel(e.target.value)}/>
                <input style={{...inp("100%"),fontFamily:"monospace"}} placeholder="/payload/path" value={ncPath} onChange={e=>setNcPath(e.target.value)}/>
                <div style={{display:"flex",gap:4}}>
                  <select value={ncOp} onChange={e=>setNcOp(e.target.value)} style={{...inp(60),padding:"4px"}}>{OPS.map(o=><option key={o} value={o}>{o}</option>)}</select>
                  {ncOp!=="pr"&&<input style={{...inp(),flex:1}} placeholder="value" value={ncVal} onChange={e=>setNcVal(e.target.value)}/>}
                </div>
                <div style={{display:"flex",gap:4}}>
                  <button onClick={addCustom} style={{flex:1,padding:"4px",borderRadius:6,border:"none",background:"#2b6cb0",color:"#fff",cursor:"pointer",fontSize:11,display:"flex",alignItems:"center",justifyContent:"center",gap:5}}><Ic d={I.plus} sz={11} color="#fff"/>Add</button>
                  <button onClick={()=>setShowAC(false)} style={{padding:"4px 8px",borderRadius:6,border:"1px solid #1f2937",background:"none",color:"#4a5568",cursor:"pointer",fontSize:11}}>Cancel</button>
                </div>
              </div>
            ):(
              <button onClick={()=>setShowAC(true)} style={{width:"100%",padding:"5px",borderRadius:6,border:"1px dashed #1f2937",background:"none",color:"#4a5568",cursor:"pointer",fontSize:11,display:"flex",alignItems:"center",justifyContent:"center",gap:5}}>
                <Ic d={I.plus} sz={11} color="#4a5568"/>custom filter
              </button>
            )}
          </div>
        </div>

        {/* Right */}
        <div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden",minHeight:0,height:"100%",alignItems:"stretch"}}>
          <div style={{display:"flex",borderBottom:"1px solid #1f2937",flexShrink:0,background:"#0f1117"}}>
            {[["chat",I.chat,"💬 Chat"],["composer",I.compose,"🧩 Composer"],["response",I.inbox,"📥 Response"]].map(([id,ic,label])=>(
              <button key={id} onClick={()=>setTab(id)} style={{padding:"9px 18px",fontSize:12,fontWeight:600,background:"none",border:"none",borderBottom:activeTab===id?"2px solid #4299e1":"2px solid transparent",color:activeTab===id?"#90cdf4":"#4a5568",cursor:"pointer",display:"flex",alignItems:"center",gap:6}}>
                <Ic d={ic} sz={13} color={activeTab===id?"#90cdf4":"#4a5568"}/>{label}
              </button>
            ))}
          </div>

          {/* CHAT */}
          {activeTab==="chat"&&<>
            <div style={{flex:1,overflowY:"auto",padding:"14px 16px",display:"flex",flexDirection:"column",gap:12,minHeight:0}}>
              {messages.length===0&&<div style={{textAlign:"center",marginTop:60,color:"#4a5568"}}>
                <div style={{marginBottom:12,display:"flex",justifyContent:"center"}}><Ic d={I.chat} sz={32} color="#2d3748"/></div>
                <div style={{fontSize:14,fontWeight:600,color:"#6b7280"}}>Ask in plain English</div>
                <div style={{fontSize:12,marginTop:4}}>"failed logins for the MFA journey in the last hour"</div>
                <div style={{fontSize:11,marginTop:8,color:"#374151"}}>⌘K to focus · click sidebar filter · build in Composer</div>
              </div>}
              {messages.map((msg,i)=><div key={i}>
                {msg.role==="user"?(
                  <div style={{display:"flex",justifyContent:"flex-end"}}><div style={{background:"#1e3a5f",border:"1px solid #2b6cb0",color:"#e2e8f0",borderRadius:"12px 12px 2px 12px",padding:"8px 12px",maxWidth:"75%",fontSize:13}}>{msg.text}</div></div>
                ):(
                  <div style={{display:"flex",gap:8}}>
                    <div style={{width:24,height:24,borderRadius:"50%",background:"linear-gradient(135deg,#4299e1,#805ad5)",display:"flex",alignItems:"center",justifyContent:"center",flexShrink:0,marginTop:3}}><Ic d={I.send} sz={12} color="#fff"/></div>
                    <div style={{flex:1}}>
                      {msg.parsed?.filter?(
                        <div style={{background:"#111827",border:"1px solid #1f2937",borderRadius:10,overflow:"hidden"}}>
                          {msg.parsed.understood&&<div style={{padding:"7px 12px",borderBottom:"1px solid #1f2937",background:"#0f1623",display:"flex",alignItems:"center",gap:6}}><Ic d={I.info} sz={12} color="#4a5568"/><span style={{fontSize:12,color:"#90cdf4",fontStyle:"italic"}}>{msg.parsed.understood}</span></div>}
                          <div style={{padding:"8px 12px",borderBottom:"1px solid #1f2937"}}>
                            <div style={{display:"flex",alignItems:"center",marginBottom:4,flexWrap:"wrap",gap:4}}>
                              <Tag label="queryFilter" color="#38a169"/><CopyBtn text={msg.parsed.filter}/>
                              <button onClick={()=>hExplain({type:"cond",filter:{path:msg.parsed.filter,op:"eq",val:""},id:"tmp"})} style={{display:"flex",alignItems:"center",gap:4,fontSize:10,padding:"2px 8px",borderRadius:4,border:"1px solid #374151",background:"#1f2937",color:"#6b7280",cursor:"pointer"}}><Ic d={I.info} sz={10} color="#6b7280"/>explain</button>
                            </div>
                            <pre style={{margin:0,fontSize:11,color:"#9cdcfe",background:"#0a0e16",padding:"7px 10px",borderRadius:6,overflowX:"auto",whiteSpace:"pre-wrap",wordBreak:"break-all"}}>{msg.parsed.filter}</pre>
                            <div style={{marginTop:4,display:"flex",alignItems:"center",gap:4}}><span style={{fontSize:10,color:"#4a5568"}}>encoded:</span><code style={{fontSize:10,color:"#718096",wordBreak:"break-all"}}>{urlEnc(msg.parsed.filter)}</code><CopyBtn text={urlEnc(msg.parsed.filter)} label="copy encoded"/></div>
                          </div>
                          {msg.parsed.curl&&<div style={{padding:"8px 12px",borderBottom:msg.parsed.notes?.length?"1px solid #1f2937":"none"}}>
                            <div style={{display:"flex",alignItems:"center",marginBottom:4,flexWrap:"wrap",gap:4}}>
                              <Tag label="curl" color="#d69e2e"/><CopyBtn text={msg.parsed.curl}/>
                              <button onClick={exportShell} style={{display:"flex",alignItems:"center",gap:4,fontSize:10,padding:"2px 8px",borderRadius:4,border:"1px solid #374151",background:"#1f2937",color:"#6b7280",cursor:"pointer"}}><Ic d={I.download} sz={10} color="#6b7280"/>.sh</button>
                              <button onClick={exportPostman} style={{display:"flex",alignItems:"center",gap:4,fontSize:10,padding:"2px 8px",borderRadius:4,border:"1px solid #374151",background:"#1f2937",color:"#6b7280",cursor:"pointer"}}><Ic d={I.download} sz={10} color="#6b7280"/>Postman</button>
                              <CopyBtn text={cUrl} label="copy URL"/>
                              <ExecBtn onExecute={(all)=>execute(msg.parsed.filter,all)} running={running} onAbort={abort} progress={progress} disabled={!(baseUrl || ((import.meta as any).env?.DEV))}/>
                            </div>
                            <pre style={{margin:0,fontSize:11,color:"#fbd38d",background:"#0a0e16",padding:"7px 10px",borderRadius:6,overflowX:"auto",whiteSpace:"pre-wrap",wordBreak:"break-all"}}>{msg.parsed.curl}</pre>
                          </div>}
                          {msg.parsed.notes?.length>0&&<div style={{padding:"7px 12px"}}>{msg.parsed.notes.map((n,ni)=><div key={ni} style={{fontSize:11,color:"#6b7280",marginBottom:2,paddingLeft:10,borderLeft:"2px solid #1f2937"}}>{n}</div>)}</div>}
                        </div>
                      ):(
                        <div style={{background:"#111827",border:"1px solid #1f2937",borderRadius:10,padding:"10px 12px",fontSize:13,color:"#e2e8f0",whiteSpace:"pre-wrap"}}>{msg.raw}</div>
                      )}
                    </div>
                  </div>
                )}
              </div>)}
              {loading&&<div style={{display:"flex",gap:8,alignItems:"center"}}><div style={{width:24,height:24,borderRadius:"50%",background:"linear-gradient(135deg,#4299e1,#805ad5)",display:"flex",alignItems:"center",justifyContent:"center"}}><Ic d={I.send} sz={12} color="#fff"/></div><div style={{display:"flex",gap:4}}>{[0,1,2].map(i=><div key={i} style={{width:6,height:6,borderRadius:"50%",background:"#4299e1",animation:"pulse 1.2s infinite",animationDelay:i*.2+"s"}}/>)}</div></div>}
              <div ref={bottomRef}/>
            </div>
            <div style={{padding:"10px 16px",borderTop:"1px solid #1f2937",background:"#0f1117",flexShrink:0}}>
              <div style={{display:"flex",gap:8}}>
                <input ref={chatInputRef} style={{...inp(),flex:1,padding:"9px 14px",fontSize:13,borderRadius:24}} placeholder="Ask in plain English… (⌘K)" value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>e.key==="Enter"&&!e.shiftKey&&send(input)}/>
                <button onClick={()=>send(input)} disabled={loading||!input.trim()} style={{padding:"9px 20px",borderRadius:24,border:"none",background:loading||!input.trim()?"#1f2937":"linear-gradient(135deg,#4299e1,#805ad5)",color:loading||!input.trim()?"#4a5568":"#fff",fontWeight:700,cursor:loading||!input.trim()?"not-allowed":"pointer",fontSize:13,display:"flex",alignItems:"center",gap:6}}>
                  <Ic d={I.send} sz={13} color={loading||!input.trim()?"#4a5568":"#fff"}/>{loading?"…":"Send"}
                </button>
              </div>
            </div>
          </>}

          {/* COMPOSER */}
          {activeTab==="composer"&&<div style={{flex:1,display:"flex",flexDirection:"column",overflow:"hidden"}}>
            <div style={{flex:1,overflowY:"auto",padding:"12px 16px",minHeight:0}}>
              <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:10}}>
                <button onClick={()=>setShowI(p=>!p)} style={{display:"flex",alignItems:"center",gap:5,fontSize:11,padding:"3px 10px",borderRadius:6,border:"1px solid #1f2937",background:showImport?"#1e3a5f":"none",color:showImport?"#90cdf4":"#4a5568",cursor:"pointer"}}><Ic d={I.upload} sz={11} color={showImport?"#90cdf4":"#4a5568"}/>Import</button>
                <div style={{flex:1}}/>
                <button onClick={()=>setRG(makeGroup("and"))} style={{display:"flex",alignItems:"center",gap:5,fontSize:11,padding:"3px 10px",borderRadius:6,border:"1px solid #1f2937",background:"none",color:"#4a5568",cursor:"pointer"}}><Ic d={I.refresh} sz={11} color="#4a5568"/>Reset</button>
              </div>
              {showImport&&<div style={{marginBottom:12,background:"#0d1117",border:"1px solid #2d3748",borderRadius:8,padding:"10px 12px"}}>
                <div style={{fontSize:11,color:"#718096",marginBottom:6}}>Paste a queryFilter string to import:</div>
                <div style={{display:"flex",gap:8}}>
                  <input style={{...inp(),flex:1,fontFamily:"monospace"}} placeholder='(/payload/level eq "ERROR" and /payload/component eq "OAuth")' value={importStr} onChange={e=>setIS(e.target.value)} onKeyDown={e=>e.key==="Enter"&&importFilter()}/>
                  <button onClick={importFilter} style={{padding:"6px 14px",borderRadius:6,border:"none",background:"#2b6cb0",color:"#fff",cursor:"pointer",fontSize:12,fontWeight:600,display:"flex",alignItems:"center",gap:5}}><Ic d={I.upload} sz={12} color="#fff"/>Import</button>
                </div>
              </div>}
              {explainResult&&<div style={{marginBottom:12,background:"#1a1a2e",border:"1px solid #553c7b",borderRadius:8,padding:"10px 12px"}}>
                <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:6}}><Ic d={I.info} sz={13} color="#d6bcfa"/><span style={{fontSize:11,color:"#d6bcfa",fontWeight:600}}>Explanation</span><button onClick={()=>setER(null)} style={{marginLeft:"auto",background:"none",border:"none",color:"#4a5568",cursor:"pointer",padding:0}}><Ic d={I.x} sz={13} color="#4a5568"/></button></div>
                <pre style={{margin:0,fontSize:11,color:"#90cdf4",fontFamily:"monospace",marginBottom:6,whiteSpace:"pre-wrap"}}>{explainResult.filter}</pre>
                {explaining?<div style={{color:"#718096",fontSize:12,display:"flex",alignItems:"center",gap:6}}><span style={{display:"inline-block",width:10,height:10,border:"2px solid #718096",borderTopColor:"transparent",borderRadius:"50%",animation:"spin 0.7s linear infinite"}}/>Explaining…</div>:<div style={{fontSize:12,color:"#d6bcfa",lineHeight:1.6}}>{explainResult.explanation}</div>}
              </div>}
              <GroupNode node={rootGroup} onUpdate={hUpdate} onDelete={hDelete} onDrop={hDrop} onMove={hMove} onExplain={hExplain} depth={0}/>
              <div style={{marginTop:8,background:"#0a0e16",border:"1px solid #1f2937",borderRadius:8,overflow:"hidden"}}>
                <div style={{padding:"4px 10px",borderBottom:"1px solid #1f2937",display:"flex",alignItems:"center",flexWrap:"wrap",gap:4}}>
                  <Tag label="queryFilter" color="#38a169"/>
                  {cFilter&&<><CopyBtn text={cFilter}/><button onClick={()=>hExplain(rootGroup)} style={{display:"flex",alignItems:"center",gap:4,fontSize:10,padding:"2px 8px",borderRadius:4,border:"1px solid #374151",background:"#1f2937",color:"#6b7280",cursor:"pointer"}}><Ic d={I.info} sz={10} color="#6b7280"/>{explaining?"…":"explain"}</button><CopyBtn text={encodedFilter} label="copy encoded"/></>}
                </div>
                <pre style={{margin:0,padding:"5px 10px",fontSize:11,color:cFilter?"#9cdcfe":"#374151",fontStyle:cFilter?"normal":"italic",whiteSpace:"pre-wrap",wordBreak:"break-all",lineHeight:1.4}}>{cFilter||"— add conditions —"}</pre>
              </div>
              <div style={{marginTop:4,background:"#0a0e16",border:"1px solid #1f2937",borderRadius:8,overflow:"hidden"}}>
                <div style={{padding:"4px 10px",borderBottom:"1px solid #1f2937",display:"flex",alignItems:"center",flexWrap:"wrap",gap:4}}>
                  <Tag label="curl" color="#d69e2e"/><CopyBtn text={cCurl}/><CopyBtn text={cUrl} label="copy URL"/>
                  <button onClick={exportShell} style={{display:"flex",alignItems:"center",gap:4,fontSize:10,padding:"2px 8px",borderRadius:4,border:"1px solid #374151",background:"#1f2937",color:"#6b7280",cursor:"pointer"}}><Ic d={I.download} sz={10} color="#6b7280"/>.sh</button>
                  <button onClick={exportPostman} style={{display:"flex",alignItems:"center",gap:4,fontSize:10,padding:"2px 8px",borderRadius:4,border:"1px solid #374151",background:"#1f2937",color:"#6b7280",cursor:"pointer"}}><Ic d={I.download} sz={10} color="#6b7280"/>Postman</button>
                </div>
                <pre style={{margin:0,padding:"5px 10px",fontSize:11,color:"#fbd38d",whiteSpace:"pre-wrap",wordBreak:"break-all",lineHeight:1.4}}>{cCurl}</pre>
              </div>
            </div>
            <div style={{padding:"10px 16px",borderTop:"1px solid #1f2937",background:"#0f1117",flexShrink:0,display:"flex",gap:8,alignItems:"center"}}>
              <span style={{fontSize:11,color:"#374151"}}>{(rootGroup.children||[]).length>0&&(rootGroup.children.length+" node"+(rootGroup.children.length>1?"s":""))}</span>
              <div style={{flex:1}}/>
              <ExecBtn onExecute={(all)=>execute(cFilter||'true',all)} running={running} onAbort={abort} progress={progress} disabled={!(baseUrl || (import.meta as any).env?.DEV)&&!running}/>
              <button onClick={()=>{send("Build curl for this exact queryFilter: "+cFilter);setTab("chat");}} disabled={!cFilter||loading} style={{display:"flex",alignItems:"center",gap:5,padding:"8px 16px",borderRadius:8,border:"none",background:!cFilter||loading?"#1f2937":"#2d3748",color:!cFilter||loading?"#4a5568":"#a0aec0",fontWeight:600,cursor:!cFilter||loading?"not-allowed":"pointer",fontSize:13}}>
                <Ic d={I.chat} sz={13} color={!cFilter||loading?"#4a5568":"#a0aec0"}/>Send to Chat
              </button>
            </div>
          </div>}

          {activeTab==="response"&&<RespViewer inp={inp} fetchNextPage={fetchNextPage} liveResp={liveResp} running={running} progress={progress} caseSensitive={caseSensitive} wholeWord={wholeWord} useRegex={useRegex}/>}
        </div>
      </div>
      <style>{"@keyframes pulse{0%,100%{opacity:.3;transform:scale(.8)}50%{opacity:1;transform:scale(1)}} @keyframes spin{to{transform:rotate(360deg)}} input:focus:not([type='checkbox']):not([type='datetime-local']),textarea:focus{border-color:#4299e1!important;box-shadow:0 0 0 2px #4299e122} input[type='datetime-local']:focus{box-shadow:0 0 0 2px #4299e122} select:focus{outline:none} input[type='datetime-local']::-webkit-calendar-picker-indicator{filter:invert(0.6) sepia(1) saturate(2) hue-rotate(180deg);cursor:pointer} input[type='datetime-local']::-webkit-datetime-edit{color:#90cdf4}"}</style>
    </div>
  );
}
