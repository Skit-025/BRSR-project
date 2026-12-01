import { useEffect, useMemo, useState } from 'react';
import { Building2, Download, Play, FileBarChart } from 'lucide-react';
import { orgApi, reportingApi } from '../api/client';

const label = (value) => value == null || value === '' ? 'Not provided' : String(value);

export default function Reporting() {
  const [nodes, setNodes] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [entityId, setEntityId] = useState('');
  const [periodId, setPeriodId] = useState('');
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([orgApi.getNodes(), orgApi.getPeriods()]).then(([n, p]) => {
      const reportable = (n.data || []).filter(x => ['group', 'company', 'subsidiary', 'root'].includes(String(x.type).toLowerCase()));
      setNodes(reportable);
      setPeriods(p.data || []);
      setEntityId(reportable[0]?.id || '');
      setPeriodId(p.data?.[0]?.id || '');
    }).catch(e => setError(e.response?.data?.detail || 'Could not load entities and reporting periods.'));
  }, []);

  const entity = useMemo(() => nodes.find(n => n.id === entityId), [nodes, entityId]);
  const period = useMemo(() => periods.find(p => p.id === periodId), [periods, periodId]);

  const loadReport = async () => {
    if (!entityId || !periodId) return;
    setLoading(true); setError('');
    try {
      const response = await reportingApi.getReport(entityId, periodId);
      setReport(response.data);
    } catch (e) {
      setReport(null);
      setError(e.response?.data?.detail || 'Report could not be compiled from the selected application data.');
    } finally { setLoading(false); }
  };

  const compile = async () => {
    if (!entityId || !periodId) return;
    setLoading(true); setError('');
    try {
      await reportingApi.compile({ entity_id: entityId, period_id: periodId });
      await loadReport();
    } catch (e) {
      setError(e.response?.data?.detail || 'Report compilation failed.');
      setLoading(false);
    }
  };

  const exportFile = async (kind) => {
    if (!entityId || !periodId) return;
    setError('');
    try {
      const result = kind === 'pdf'
        ? await reportingApi.exportPdf(entityId, periodId)
        : await reportingApi.exportHtml(entityId, periodId);
      const url = URL.createObjectURL(result.data);
      if (kind === 'html') window.open(url, '_blank', 'noopener');
      else {
        const a = document.createElement('a'); a.href = url; a.download = `BRSR_${entity?.code || entityId}_${period?.code || periodId}.pdf`; a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { setError(e.response?.data?.detail || `Could not export ${kind.toUpperCase()}.`); }
  };

  const summary = report?.principle_6_summary?.current || {};
  const sectionA = report?.section_a_disclosures || {};
  const sectionB = report?.section_b_disclosures || {};
  const fieldRows = [
    ['Entity', report?.entity_name], ['CIN', report?.section_a?.cin],
    ['Financial year', report?.financial_year], ['Reporting boundary', sectionA['13']],
    ['Incorporation year', sectionA['3']], ['Registered office', sectionA['4']],
    ['Employees', report?.section_a?.total_employees], ['Operating sites', report?.section_a?.operating_plants_and_sites_count],
  ];

  return <div className="page-content anim-fade">
    <div className="page-header">
      <div><h1 className="page-title">BRSR Report</h1><p className="page-subtitle">Compiled from disclosures stored for the selected entity and reporting period.</p></div>
      <div className="page-actions">
        <button className="btn btn-secondary btn-sm" onClick={() => exportFile('html')} disabled={!report}><FileBarChart size={13}/> Preview HTML</button>
        <button className="btn btn-secondary btn-sm" onClick={() => exportFile('pdf')} disabled={!report}><Download size={13}/> PDF</button>
        <button className="btn btn-primary btn-sm" onClick={compile} disabled={loading || !entityId || !periodId}><Play size={13}/>{loading ? 'Compiling…' : 'Compile report'}</button>
      </div>
    </div>
    {error && <div className="card" role="alert" style={{padding:14, color:'var(--red-500)'}}>{error}</div>}
    <div className="card" style={{marginBottom:16}}><div className="card-body" style={{display:'flex',gap:12,alignItems:'center',flexWrap:'wrap'}}>
      <label className="flex items-center gap-2"><Building2 size={15}/><span>Entity</span><select value={entityId} onChange={e=>{setEntityId(e.target.value);setReport(null)}}>{nodes.map(n=><option key={n.id} value={n.id}>{n.name} ({n.code})</option>)}</select></label>
      <label className="flex items-center gap-2"><span>Reporting period</span><select value={periodId} onChange={e=>{setPeriodId(e.target.value);setReport(null)}}>{periods.map(p=><option key={p.id} value={p.id}>{p.financial_year || p.code}</option>)}</select></label>
      <span className="text-muted text-sm">Changing either selection recompiles against that entity’s saved disclosures.</span>
    </div></div>
    {!report ? <div className="card"><div className="card-body">Select an entity and period, then compile the report to preview its saved disclosures.</div></div> : <div className="flex-col gap-4">
      <div className="card"><div className="card-header"><div className="card-title">Report integrity</div></div><div className="card-body">
        <div className="text-sm">Snapshot SHA-256: <span className="mono">{report.snapshot_hash}</span></div>
        <div className="text-muted text-sm" style={{marginTop:6}}>Compiled {new Date(report.generated_at).toLocaleString()} · {report.report_type} · {report.period_code}</div>
      </div></div>
      <div className="card"><div className="card-header"><div className="card-title">Section A · General disclosures</div></div><div className="table-wrap"><table><thead><tr><th>Disclosure</th><th>Value from application</th></tr></thead><tbody>{fieldRows.map(([k,v])=><tr key={k}><td>{k}</td><td>{label(v)}</td></tr>)}</tbody></table></div></div>
      <div className="card"><div className="card-header"><div className="card-title">Section B · Governance and policies</div></div><div className="table-wrap"><table><thead><tr><th>Disclosure</th><th>Value from application</th></tr></thead><tbody>{Object.entries(sectionB).map(([k,v])=><tr key={k}><td>{k.replaceAll('_',' ')}</td><td>{label(v)}</td></tr>)}</tbody></table></div></div>
      <div className="card"><div className="card-header"><div className="card-title">Section C · Principle 6 metrics</div></div><div className="table-wrap"><table><thead><tr><th>Disclosure</th><th>Current FY</th><th>Unit</th></tr></thead><tbody>{[
        ['Energy consumption',summary.energy?.total,'GJ'],['Water withdrawn',summary.water?.withdrawn,'kL'],['Scope 1 emissions',summary.ghg?.scope1,'tCO₂e'],['Scope 2 emissions',summary.ghg?.scope2,'tCO₂e'],['Scope 3 emissions',summary.ghg?.scope3,'tCO₂e'],['Waste generated',summary.waste?.generated,'MT'],
      ].map(([k,v,u])=><tr key={k}><td>{k}</td><td>{label(v)}</td><td>{u}</td></tr>)}</tbody></table></div></div>
      <div className="card"><div className="card-body text-muted text-sm">Only disclosures currently collected by the application can be populated. Fields shown as “Not provided” have no saved value; unsupported principles are not represented as measured data.</div></div>
    </div>}
  </div>;
}
