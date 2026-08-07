import React, { useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, ChevronDown, Download, Filter, HeartPulse, Plus, Search, ShieldCheck, XCircle } from 'lucide-react';
import { REPORT_FILTER_OPTIONS } from '../constants';
import { Incident } from '../types';
import { portalApi } from '../services/portalApi';

const INCIDENT_TYPE_OPTIONS = [
  { value: 'ALL', label: 'All types' },
  { value: 'HAZARD', label: 'Crowd / Hazard' },
  { value: 'MEDICAL', label: 'Medical' },
  { value: 'NAVIGATION', label: 'Navigation' },
  { value: 'SOS', label: 'SOS' },
];

const STATUS_OPTIONS = [
  { value: 'ALL', label: 'All statuses' },
  { value: 'New', label: 'New' },
  { value: 'Assigned', label: 'Assigned' },
  { value: 'Resolved', label: 'Resolved' },
  { value: 'Critical', label: 'Critical' },
];

export const ReportingView: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [zoneFilter, setZoneFilter] = useState('ALL');
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [incidents, setIncidents] = useState<Incident[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    critical: 0,
    assigned: 0,
    resolved: 0,
    medical: 0,
  });
  const [zoneOptions, setZoneOptions] = useState<Array<{ value: string; label: string }>>([{ value: 'ALL', label: 'All zones' }]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [expandedIncidentId, setExpandedIncidentId] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    type: 'HAZARD',
    zoneId: 'zone-haram',
    priority: 2,
  });

  const loadReports = async () => {
    try {
      setLoading(true);
      const response = await portalApi.getReports({
        search: searchTerm,
        status: statusFilter,
        type: typeFilter,
        zone: zoneFilter,
        severity: severityFilter,
      });
      setIncidents(response.incidents);
      setSummary(response.summary);
      setZoneOptions([{ value: 'ALL', label: 'All zones' }, ...response.zones.map((zone) => ({ value: zone.id, label: zone.name }))]);
      setError('');
    } catch (err: any) {
      setError(err?.message || 'Could not load incident records.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadReports();
    }, 200);

    return () => window.clearTimeout(timeoutId);
  }, [searchTerm, statusFilter, typeFilter, zoneFilter, severityFilter]);

  const filteredIncidents = useMemo(() => incidents, [incidents]);

  const handleExport = async () => {
    try {
      const csv = await portalApi.exportReportsCsv({
        search: searchTerm,
        status: statusFilter,
        type: typeFilter,
        zone: zoneFilter,
        severity: severityFilter,
      });
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'mulabbi-incidents.csv';
      link.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err?.message || 'Could not export incident records.');
    }
  };

  const handleCreateIncident = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');

    try {
      await portalApi.createIncident(form);
      setShowCreateModal(false);
      setSuccessMessage('Incident logged successfully.');
      window.setTimeout(() => setSuccessMessage(''), 3000);
      setForm({
        title: '',
        description: '',
        type: 'HAZARD',
        zoneId: 'zone-haram',
        priority: 2,
      });
      await loadReports();
    } catch (err: any) {
      setError(err?.message || 'Could not log the incident.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="h-full flex flex-col gap-6">
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Visible Incidents</p>
              <h3 className="text-2xl font-bold text-charcoal mt-1">{summary.total}</h3>
            </div>
            <div className="bg-charcoal/10 text-charcoal p-2 rounded-lg"><Activity size={18} /></div>
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Critical Cases</p>
              <h3 className="text-2xl font-bold text-charcoal mt-1">{summary.critical}</h3>
            </div>
            <div className="bg-red-100 text-red-600 p-2 rounded-lg"><AlertTriangle size={18} /></div>
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Assigned Units</p>
              <h3 className="text-2xl font-bold text-charcoal mt-1">{summary.assigned}</h3>
            </div>
            <div className="bg-gold/20 text-gold-hover p-2 rounded-lg"><ShieldCheck size={18} /></div>
          </div>
        </div>
        <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wide">Medical Cases</p>
              <h3 className="text-2xl font-bold text-charcoal mt-1">{summary.medical}</h3>
            </div>
            <div className="bg-blue-100 text-blue-700 p-2 rounded-lg"><HeartPulse size={18} /></div>
          </div>
        </div>
      </div>

      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-4 rounded-xl shadow-sm border border-gray-100">
        <div className="flex flex-wrap items-center gap-4 w-full md:w-auto">
          <div className="relative flex-1 md:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              type="text"
              placeholder="Search by ID, title, location, or type..."
              className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-gold/20"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2 px-3 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 bg-white">
            <Filter size={16} />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-transparent text-sm outline-none"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 bg-white hover:bg-gray-50"
          >
            {INCIDENT_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
          </select>
          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            className="px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 bg-white hover:bg-gray-50"
          >
            {zoneOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="px-4 py-2 border border-gray-200 rounded-lg text-sm text-gray-600 bg-white hover:bg-gray-50"
          >
            {REPORT_FILTER_OPTIONS.severity.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto">
          <button
            onClick={() => void handleExport()}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-white border border-gray-200 text-charcoal rounded-lg text-sm font-medium hover:border-gold transition-colors shadow-sm"
          >
            <Download size={16} />
            Export CSV
          </button>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-gold text-white rounded-lg text-sm font-bold hover:bg-gold-hover shadow-lg transition-colors"
          >
            <Plus size={16} />
            Log New Incident
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {successMessage && (
        <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
          {successMessage}
        </div>
      )}

      <div className="flex-1 bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Incident ID</th>
                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Title</th>
                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Type</th>
                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Location</th>
                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Severity</th>
                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Status</th>
                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">Time Reported</th>
                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {!loading && filteredIncidents.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-sm text-gray-500">
                    No incidents matched the current filter.
                  </td>
                </tr>
              )}
              {filteredIncidents.map((incident) => (
                <React.Fragment key={incident.id}>
                <tr className="hover:bg-cream/50 transition-colors group">
                  <td className="p-4 text-sm font-mono text-gray-600">{incident.reference || incident.id}</td>
                  <td className="p-4 text-sm font-semibold text-charcoal">{incident.title}</td>
                  <td className="p-4">
                    <span className="text-sm font-medium text-charcoal">{incident.type}</span>
                  </td>
                  <td className="p-4 text-sm text-gray-600">{incident.locationName}</td>
                  <td className="p-4">
                    <span className={`px-2 py-1 rounded text-xs font-bold ${
                      incident.severity === 'Critical'
                        ? 'bg-red-100 text-red-700'
                        : incident.severity === 'High'
                          ? 'bg-orange-100 text-orange-700'
                          : incident.severity === 'Medium'
                            ? 'bg-blue-100 text-blue-700'
                            : 'bg-gray-100 text-gray-600'
                    }`}>
                      {incident.severity}
                    </span>
                  </td>
                  <td className="p-4">
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${
                        incident.status === 'Resolved' ? 'bg-green-500' : incident.status === 'Critical' ? 'bg-red-500' : 'bg-gold'
                      }`}></span>
                      <span className="text-sm text-gray-700">{incident.status}</span>
                    </div>
                  </td>
                  <td className="p-4 text-sm text-gray-500">{new Date(incident.timeReported).toLocaleTimeString()}</td>
                  <td className="p-4 text-right">
                    <button
                      type="button"
                      onClick={() => setExpandedIncidentId((current) => current === incident.id ? null : incident.id)}
                      className="p-1 hover:bg-gray-100 rounded text-gray-400 hover:text-charcoal transition-colors"
                    >
                      <ChevronDown size={16} className={expandedIncidentId === incident.id ? 'rotate-180 transition-transform' : 'transition-transform'} />
                    </button>
                  </td>
                </tr>
                {expandedIncidentId === incident.id && (
                  <tr className="bg-gray-50">
                    <td colSpan={8} className="px-4 py-4">
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                        <div className="md:col-span-2">
                          <p className="text-xs font-bold text-gray-500 uppercase mb-1">Operational Summary</p>
                          <p className="text-gray-700">{incident.description}</p>
                        </div>
                        <div className="space-y-2">
                          <div>
                            <p className="text-xs font-bold text-gray-500 uppercase">Pilgrim Case</p>
                            <p className="text-gray-700">{incident.pilgrim?.name || 'Not attached'}</p>
                          </div>
                          <div>
                            <p className="text-xs font-bold text-gray-500 uppercase">Assigned Unit</p>
                            <p className="text-gray-700">{incident.assignedResourceName || 'Not yet assigned'}</p>
                          </div>
                          <div>
                            <p className="text-xs font-bold text-gray-500 uppercase">Zone</p>
                            <p className="text-gray-700">{incident.locationName}</p>
                          </div>
                        </div>
                      </div>
                    </td>
                  </tr>
                )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-4 border-t border-gray-200 bg-gray-50 flex justify-between items-center text-sm text-gray-500">
          <span>{loading ? 'Loading incident records...' : `Showing ${filteredIncidents.length} incident records`}</span>
          <span>Filters update the live result set instantly.</span>
        </div>
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-xl rounded-xl shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
              <h3 className="text-lg font-bold text-charcoal">Log New Incident</h3>
              <button onClick={() => setShowCreateModal(false)} className="text-gray-400 hover:text-red-500">
                <XCircle size={22} />
              </button>
            </div>

            <form onSubmit={handleCreateIncident} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Incident Title</label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold/20 outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Description</label>
                <textarea
                  required
                  value={form.description}
                  onChange={(e) => setForm((prev) => ({ ...prev, description: e.target.value }))}
                  className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg focus:ring-2 focus:ring-gold/20 outline-none min-h-28 resize-none"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Type</label>
                  <select
                    value={form.type}
                    onChange={(e) => setForm((prev) => ({ ...prev, type: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
                  >
                    {INCIDENT_TYPE_OPTIONS.filter((option) => option.value !== 'ALL').map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Zone</label>
                  <select
                    value={form.zoneId}
                    onChange={(e) => setForm((prev) => ({ ...prev, zoneId: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
                  >
                    {zoneOptions.filter((option) => option.value !== 'ALL').map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Priority</label>
                  <select
                    value={String(form.priority)}
                    onChange={(e) => setForm((prev) => ({ ...prev, priority: Number(e.target.value) }))}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg bg-white"
                  >
                    <option value="1">1 - Critical</option>
                    <option value="2">2 - High</option>
                    <option value="3">3 - Medium</option>
                    <option value="4">4 - Low</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => setShowCreateModal(false)} className="px-5 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 font-bold hover:bg-gray-100">
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="px-5 py-2 rounded-lg bg-gold text-white font-bold hover:bg-gold-hover disabled:opacity-60">
                  {submitting ? 'Saving...' : 'Submit Incident'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
