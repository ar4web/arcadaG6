import { useState } from 'react';
import { BrainCircuit, Check, KeyRound, LockKeyhole, Plug, ShieldCheck, TriangleAlert, X } from 'lucide-react';
import { Badge, CardHeader, Modal, Toggle } from '../components/UI';
import { useStoredState } from '../lib/store';
import type { Role } from '../lib/data';


export type AiProvider = 'OpenAI' | 'Anthropic' | 'Google Gemini' | 'Azure OpenAI' | 'Amazon Bedrock' | 'Custom endpoint';
export interface AiConnection {
  provider: AiProvider;
  baseUrl: string;
  model: string;
  credentialRef: string;
  credential: string;
  keyStoredLocally: boolean;
  dataSharing: 'None — disabled' | 'Aggregated metrics only' | 'Full records';
  reviewRequired: boolean;
  enabled: boolean;
}

const providers: { name: AiProvider; model: string; desc: string; transport: string }[] = [
  { name: 'OpenAI', model: 'gpt-4o-mini', desc: 'Assistant drafting, policy summaries, report narratives.', transport: 'HTTPS · server-side proxy' },
  { name: 'Anthropic', model: 'claude-sonnet-5', desc: 'Long-document reasoning over policies and handbooks.', transport: 'HTTPS · server-side proxy' },
  { name: 'Google Gemini', model: 'gemini-2.5-flash', desc: 'Multilingual Arabic + English summaries and Q&A.', transport: 'HTTPS · server-side proxy' },
  { name: 'Azure OpenAI', model: 'deployment name', desc: 'Enterprise deployment with your own tenant and region.', transport: 'HTTPS · private tenant' },
  { name: 'Amazon Bedrock', model: 'model ARN', desc: 'Runs inside your AWS account with existing guardrails.', transport: 'HTTPS · private cloud' },
  { name: 'Custom endpoint', model: 'endpoint model', desc: 'Your own gateway or on-premise inference service.', transport: 'HTTPS · mTLS optional' },
];

interface Props {
  role: Role;
  notify: (s: string) => void;
  log: (s: string) => void;
}

const emptyConnection = (provider: AiProvider): AiConnection => ({ provider, baseUrl: '', model: providers.find(p => p.name === provider)?.model ?? '', credentialRef: '', credential: '', keyStoredLocally: false, dataSharing: 'None — disabled', reviewRequired: true, enabled: false });

export default function Ai({ role, notify, log }: Props) {
  const [connection, setConnection] = useStoredState<AiConnection>('arcada-ai-v1', emptyConnection('OpenAI'));
  const [setup, setSetup] = useState<AiProvider | null>(null);
  const [draft, setDraft] = useState<AiConnection>(connection);

  const canConfigure = role === 'Admin';
  // "Configured" means a base URL and a vault reference exist. Data sharing is a separate switch.
  const configured = Boolean(connection.baseUrl && connection.credentialRef);
  const sharing = connection.dataSharing !== 'None — disabled';
  const status = !configured
    ? { tone: 'gray' as const, label: 'No connection' }
    : sharing
      ? { tone: 'green' as const, label: 'Reference saved · sharing enabled' }
      : { tone: 'orange' as const, label: 'Reference saved · sharing off' };

  function openSetup(provider: AiProvider) {
    if (!canConfigure) { notify('Only workspace administrators can change AI connections.'); return; }
    setDraft({ ...emptyConnection(provider), credentialRef: connection.credentialRef, credential: '', dataSharing: connection.dataSharing, reviewRequired: connection.reviewRequired });
    setSetup(provider);
  }

  function saveSetup() {
    if (!setup) return;
    if (!draft.baseUrl.trim()) { notify('Add the provider base URL so the request can be routed.'); return; }
    if (!draft.credentialRef.trim()) { notify('Add a credential reference. Store the secret in your vault, never in this workspace.'); return; }
    const next: AiConnection = { ...draft, provider: setup, baseUrl: draft.baseUrl.trim(), credentialRef: draft.credentialRef.trim(), credential: '', enabled: draft.dataSharing !== 'None — disabled', keyStoredLocally: false };
    setConnection(next);
    log(`Saved ${setup} AI connection reference (secret not stored)`);
    notify(`${setup} connection reference saved. No secret was stored and no external call was made.`);
    setSetup(null);
  }

  function disconnect() {
    const provider = connection.provider;
    setConnection({ ...emptyConnection(provider) });
    log(`Removed ${provider} AI connection reference`);
    notify(`${provider} connection removed.`);
  }

  const capabilities = [
    { title: 'Policy and handbook answers', desc: 'Grounded answers with cited policy text, never invented rules.', tone: 'green' as const },
    { title: 'Report narrative drafts', desc: 'Plain-language summaries of headcount, turnover and document risk.', tone: 'green' as const },
    { title: 'Leave and request triage', desc: 'Draft responses and suggested next steps for a human reviewer.', tone: 'green' as const },
    { title: 'Payroll and GOSI calculation', desc: 'Drafting only. Figures are always produced by the shared calculation engine.', tone: 'orange' as const },
    { title: 'Automated approvals', desc: 'Not supported. Approvers stay human, and no AI action is irreversible.', tone: 'orange' as const },
    { title: 'Unrestricted employee profiling', desc: 'Not supported. Data sharing is opt-in, scoped and reviewable.', tone: 'orange' as const },
  ];

  return <>
    <div className="page-intro">
      <div>
        <div className="eyebrow">BRING YOUR OWN AI</div>
        <h1>AI connections<span className="heading-dot">.</span></h1>
        <p>Connect your own provider. Secrets stay in your vault; Arcada keeps the reference and the guardrails.</p>
      </div>
      <div className="page-actions">
        <Badge tone={status.tone}>{status.label}</Badge>
      </div>
    </div>

    <div className="mini-stats">
      <div><BrainCircuit size={20}/><span>Provider<strong>{connection.provider}</strong></span></div>
      <div><LockKeyhole size={20}/><span>Credential handling<strong>{connection.keyStoredLocally ? 'Stored locally — not recommended' : 'Vault reference only'}</strong></span></div>
      <div><ShieldCheck size={20}/><span>Data shared<strong>{connection.dataSharing}</strong></span></div>
      <div><TriangleAlert size={20}/><span>Human review<strong>{connection.reviewRequired ? 'Required' : 'Optional'}</strong></span></div>
    </div>

    <div className="reports-grid">
      <section className="card compliance-card">
        <CardHeader title="Current connection" subtitle="The provider Arcada would call through your secure server proxy. No provider call is made from this page." tip="Requests must go through your backend with the stored vault reference."/>
        <div className="result-panel">
          <span className="result-label">Connection</span>
          <strong className="result-value">{connection.provider}</strong>
          <div className="result-rows">
            <div><span>Base URL</span><strong>{connection.baseUrl || 'Not set'}</strong></div>
            <div><span>Model</span><strong>{connection.model || 'Not set'}</strong></div>
            <div><span>Credential reference</span><strong>{connection.credentialRef || 'Not set'}</strong></div>
            <div><span>Secret stored here</span><strong>{connection.keyStoredLocally ? 'Yes' : 'No'}</strong></div>
          </div>
        </div>
        <div className="modal-actions">
          <button className="button secondary" disabled={!canConfigure} onClick={() => openSetup(connection.provider)}>Edit connection</button>
          <button className="button danger" disabled={!canConfigure || (!connection.baseUrl && !connection.credentialRef)} onClick={disconnect}>Remove connection</button>
        </div>
        {!canConfigure && <p className="form-note"><LockKeyhole size={13}/>Only administrators can change the AI connection.</p>}
      </section>

      <section className="card compliance-card">
        <CardHeader title="What the AI may do here" subtitle="Scoped, reviewable, and never allowed to bypass a control."/>
        <div className="checklist">{capabilities.map(c => <div className="checklist" key={c.title} style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '11px 12px', border: '1px solid #dee9e9', borderRadius: 7, background: '#f8fcfc' }}><Badge tone={c.tone}>{c.tone === 'green' ? 'Allowed' : 'Restricted'}</Badge><span style={{ fontSize: 11, color: '#5d7171', flex: 1 }}><strong>{c.title}</strong><br/><small>{c.desc}</small></span></div>)}</div>
      </section>

      <section className="card compliance-card">
        <CardHeader title="Choose a provider" subtitle="Each provider is a separate opt-in connection with its own scopes." action={<button className="button secondary compact" onClick={() => openSetup(connection.provider === 'OpenAI' ? 'Anthropic' : 'OpenAI')}>New connection<Plug size={14}/></button>}/>
        <div className="table-scroll"><table><thead><tr><th>Provider</th><th>Model</th><th>Transport</th><th>Status</th></tr></thead><tbody>{providers.map(p => <tr key={p.name}><td><strong>{p.name}</strong><small>{p.desc}</small></td><td>{p.model}</td><td>{p.transport}</td><td>{connection.provider === p.name && configured ? <Badge tone="green">Selected</Badge> : <button className="text-link" onClick={() => openSetup(p.name)}>Connect<X size={13}/></button>}</td></tr>)}</tbody></table></div>
      </section>

      <section className="card compliance-card">
        <CardHeader title="Data-sharing controls" subtitle="Opt-in scope for anything sent to a model provider."/>
        <label className="form-label">Shared data scope<select value={connection.dataSharing} disabled={!canConfigure} onChange={e => { setConnection({ ...connection, dataSharing: e.target.value as AiConnection['dataSharing'], enabled: e.target.value !== 'None — disabled' }); log('Updated AI data-sharing scope'); notify('Data-sharing scope saved.'); }}><option>None — disabled</option><option>Aggregated metrics only</option><option>Full records</option></select></label>
        <Toggle label="Human review before any AI action" description="Every AI suggestion stays a draft until a person confirms it." checked={connection.reviewRequired} onChange={() => { setConnection({ ...connection, reviewRequired: !connection.reviewRequired }); log('Updated AI review requirement'); notify('Review requirement updated.'); }}/>
        <Toggle label="Store the provider secret in this browser" description="Not recommended. Leave off and reference a server-side vault secret." checked={connection.keyStoredLocally} onChange={() => { setConnection({ ...connection, keyStoredLocally: !connection.keyStoredLocally }); log('Updated AI secret storage preference'); notify('Secret storage preference updated.'); }}/>
        <p className="form-note"><ShieldCheck size={13}/>Scope changes apply to future requests only. Existing audit entries are retained.</p>
      </section>
    </div>

    <div className="methodology"><LockKeyhole size={20}/><div><strong>Credential boundary</strong><p>This prototype stores a reference, never the provider secret, and makes no external call. A production connection must terminate on your backend, use short-lived credentials, restrict egress, and log every prompt and response.</p></div></div>

    {setup && <Modal title={`${setup} connection`} subtitle="Save a server-side connection reference. The secret stays in your vault." onClose={() => setSetup(null)}>
      <div className="notice"><KeyRound size={18}/><p>Paste a reference to the secret in your vault (for example <code>vault:prod/ai/openai</code>). Do not paste the API key itself.</p></div>
      <label className="form-label">Provider base URL<input value={draft.baseUrl} onChange={e => setDraft({ ...draft, baseUrl: e.target.value })} placeholder="https://api.provider.example/v1" required/></label>
      <div className="form-grid">
        <label className="form-label">Model<input value={draft.model} onChange={e => setDraft({ ...draft, model: e.target.value })} required/></label>
        <label className="form-label">Credential reference<input value={draft.credentialRef} onChange={e => setDraft({ ...draft, credentialRef: e.target.value })} placeholder="vault:prod/ai/provider" required/></label>
      </div>
      <label className="form-label">Shared data scope<select value={draft.dataSharing} onChange={e => setDraft({ ...draft, dataSharing: e.target.value as AiConnection['dataSharing'] })}><option>None — disabled</option><option>Aggregated metrics only</option><option>Full records</option></select></label>
      <label className="checklist"><input type="checkbox" checked={draft.reviewRequired} onChange={() => setDraft({ ...draft, reviewRequired: !draft.reviewRequired })}/><span>Human review required before any AI output is used</span></label>
      <div className="modal-actions"><button className="button secondary" onClick={() => setSetup(null)}>Cancel</button><button className="button primary" onClick={saveSetup}>Save connection reference<Check size={15}/></button></div>
    </Modal>}
  </>;
}
