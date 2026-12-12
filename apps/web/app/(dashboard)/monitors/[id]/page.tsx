'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { apiClient } from '@/lib/api-client';
import { useWebSocket } from '@/hooks/use-websocket';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import {
  ArrowLeft,
  Radio,
  Clock,
  Zap,
  ShieldCheck,
  AlertTriangle,
  Play,
  Pause,
  Trash2,
  ExternalLink,
  Loader2,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { toast } from 'sonner';

interface MonitorDetail {
  id: string;
  name: string;
  url: string;
  method: string;
  intervalSeconds: number;
  timeout: number;
  expectedStatus: number;
  status: 'up' | 'down' | 'degraded' | 'unknown';
  isActive: boolean;
  lastCheckedAt: string | null;
  createdAt: string;
}

interface MonitorStats {
  uptimePercentage: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  p99LatencyMs: number;
  totalChecks: number;
}

interface MonitorStatsResponse {
  monitor?: {
    id: string;
    name: string;
    status: string;
    lastCheckedAt: string | null;
  };
  stats?: MonitorStats;
}

interface CheckResult {
  id: string;
  monitorId: string;
  statusCode: number | null;
  latencyMs: number;
  status: 'up' | 'down' | 'degraded';
  error: string | null;
  checkedAt: string;
}

interface IncidentItem {
  id: string;
  type: string;
  cause: string | null;
  startedAt: string;
  resolvedAt: string | null;
}

interface ChartPoint {
  time: string;
  latency: number;
  status: 'up' | 'down' | 'degraded';
  statusCode: number | null;
}

export default function MonitorDetailPage() {
  const params = useParams();
  const router = useRouter();
  const monitorId = params.id as string;
  const { subscribe, isConnected } = useWebSocket();

  const [monitor, setMonitor] = useState<MonitorDetail | null>(null);
  const [stats, setStats] = useState<MonitorStats | null>(null);
  const [checks, setChecks] = useState<CheckResult[]>([]);
  const [chartData, setChartData] = useState<ChartPoint[]>([]);
  const [incidents, setIncidents] = useState<IncidentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    async function loadMonitorData() {
      try {
        const [monRes, statsRes, resultsRes, incRes] = await Promise.all([
          apiClient.get<MonitorDetail>(`/api/monitors/${monitorId}`),
          apiClient.get<MonitorStatsResponse | MonitorStats>(`/api/monitors/${monitorId}/stats`),
          apiClient.get<CheckResult[]>(`/api/monitors/${monitorId}/results?limit=30`),
          apiClient.get<IncidentItem[]>(`/api/incidents?monitorId=${monitorId}&limit=5`),
        ]);

        if (!active) return;

        if (monRes.success && monRes.data) {
          setMonitor(monRes.data);
        }

        if (statsRes.success && statsRes.data) {
          const raw = statsRes.data as MonitorStatsResponse & Partial<MonitorStats>;
          const resolvedStats =
            raw.stats ?? (typeof raw.uptimePercentage === 'number' ? (raw as MonitorStats) : null);
          if (resolvedStats) {
            setStats(resolvedStats);
          }
        }

        if (resultsRes.success && resultsRes.data) {
          setChecks(resultsRes.data);
          // Transform for Recharts (reversed so chronological left-to-right)
          const reversed: ChartPoint[] = [...resultsRes.data].reverse().map((c) => ({
            time: new Date(c.checkedAt).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
            latency: c.latencyMs,
            status: c.status,
            statusCode: c.statusCode,
          }));
          setChartData(reversed);
        }

        if (incRes.success && incRes.data) {
          setIncidents(incRes.data);
        }
      } catch {
        if (active) {
          toast.error('Failed to load monitor details');
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    loadMonitorData();

    return () => {
      active = false;
    };
  }, [monitorId]);

  // Real-time WebSocket listener for live checks and incidents
  useEffect(() => {
    const unsubCheck = subscribe('health-check:result', (data) => {
      if (data.monitorId === monitorId) {
        const timeStr = new Date(data.checkedAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        // Prepend check to recent table
        const newCheck: CheckResult = {
          id: `live-${Date.now()}-${Math.random()}`,
          monitorId,
          statusCode: data.statusCode,
          latencyMs: data.latencyMs,
          status: data.status,
          error: null,
          checkedAt: data.checkedAt,
        };

        setChecks((prev) => [newCheck, ...prev.slice(0, 29)]);

        // Append to Recharts telemetry graph
        setChartData((prev) => [
          ...prev.slice(-29),
          {
            time: timeStr,
            latency: data.latencyMs,
            status: data.status,
            statusCode: data.statusCode,
          },
        ]);

        // Update monitor status
        setMonitor((prev) =>
          prev ? { ...prev, status: data.status, lastCheckedAt: data.checkedAt } : null
        );

        // Refresh computed stats (avg, p95, p99, uptime)
        apiClient
          .get<MonitorStatsResponse | MonitorStats>(`/api/monitors/${monitorId}/stats`)
          .then((res) => {
            if (res.success && res.data) {
              const raw = res.data as MonitorStatsResponse & Partial<MonitorStats>;
              const resolvedStats =
                raw.stats ?? (typeof raw.uptimePercentage === 'number' ? (raw as MonitorStats) : null);
              if (resolvedStats) {
                setStats(resolvedStats);
              }
            }
          })
          .catch(() => {
            // Non-fatal background stats refresh
          });
      }
    });

    const unsubIncidentCreated = subscribe('incident:created', (data) => {
      if (data.monitorId === monitorId) {
        setIncidents((prev) => [
          {
            id: data.incidentId,
            type: data.type,
            cause: 'Automated health check failure',
            startedAt: data.startedAt,
            resolvedAt: null,
          },
          ...prev.filter((i) => i.id !== data.incidentId).slice(0, 4),
        ]);
      }
    });

    const unsubIncidentResolved = subscribe('incident:resolved', (data) => {
      if (data.monitorId === monitorId) {
        setIncidents((prev) =>
          prev.map((inc) =>
            inc.id === data.incidentId ? { ...inc, resolvedAt: data.resolvedAt } : inc
          )
        );
      }
    });

    return () => {
      unsubCheck();
      unsubIncidentCreated();
      unsubIncidentResolved();
    };
  }, [monitorId, subscribe]);

  const handleTogglePause = async () => {
    if (!monitor) return;
    const action = monitor.isActive ? 'pause' : 'resume';
    try {
      const res = await apiClient.post(`/api/monitors/${monitor.id}/${action}`);
      if (res.success) {
        toast.success(`Monitor ${action}d`);
        setMonitor((prev) => (prev ? { ...prev, isActive: !prev.isActive } : null));
      }
    } catch {
      toast.error(`Failed to ${action} monitor`);
    }
  };

  const handleDelete = async () => {
    if (!monitor) return;
    if (!confirm(`Are you sure you want to delete "${monitor.name}"?`)) return;

    try {
      const res = await apiClient.delete(`/api/monitors/${monitor.id}`);
      if (res.success) {
        toast.success('Monitor deleted successfully');
        router.push('/monitors');
      }
    } catch {
      toast.error('Failed to delete monitor');
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  if (!monitor) {
    return (
      <div className="text-center py-16">
        <h2 className="text-xl font-bold text-white">Monitor not found</h2>
        <p className="text-sm text-slate-400 mt-1">
          The requested monitor does not exist or has been removed.
        </p>
        <Link href="/monitors">
          <Button variant="outline" className="mt-4">
            Back to Monitors
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Back Link */}
      <Link
        href="/monitors"
        className="inline-flex items-center text-xs font-semibold text-slate-400 hover:text-white transition-colors"
      >
        <ArrowLeft className="h-3.5 w-3.5 mr-1" /> Back to Monitors
      </Link>

      {/* Header Info Banner */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-4 border-b border-slate-800">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-white">
              {monitor.name}
            </h1>
            <Badge variant="outline" className="font-mono text-xs border-slate-700">
              {monitor.method}
            </Badge>
            {monitor.isActive ? (
              monitor.status === 'up' ? (
                <Badge variant="success">OPERATIONAL</Badge>
              ) : monitor.status === 'down' ? (
                <Badge variant="destructive">DOWN</Badge>
              ) : (
                <Badge variant="warning">DEGRADED</Badge>
              )
            ) : (
              <Badge variant="outline">PAUSED</Badge>
            )}
          </div>

          <div className="flex items-center gap-3 mt-1.5 text-xs text-slate-400">
            <a
              href={monitor.url}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-indigo-400 hover:underline flex items-center gap-1"
            >
              {monitor.url} <ExternalLink className="h-3 w-3" />
            </a>
            <span>•</span>
            <span className="flex items-center gap-1">
              <Clock className="h-3 w-3 text-slate-500" />
              Interval: {monitor.intervalSeconds}s
            </span>
            <span>•</span>
            <span>Timeout: {monitor.timeout}ms</span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleTogglePause}
            className="text-slate-200 border-slate-700 hover:bg-slate-800"
          >
            {monitor.isActive ? (
              <>
                <Pause className="h-3.5 w-3.5 mr-1.5" /> Pause Checks
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 mr-1.5 text-emerald-400" /> Resume
              </>
            )}
          </Button>

          <Button
            variant="destructive"
            size="sm"
            onClick={handleDelete}
            className="bg-rose-600/90 hover:bg-rose-600 shadow-sm"
          >
            <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Delete
          </Button>
        </div>
      </div>

      {/* KPI Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-slate-900/60 border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-slate-400">Uptime (24h)</CardTitle>
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-emerald-400">
              {stats ? `${stats.uptimePercentage.toFixed(2)}%` : '--'}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">
              {stats
                ? stats.totalChecks === 0
                  ? 'Awaiting first check'
                  : stats.uptimePercentage === 100
                    ? `Zero downtime across ${stats.totalChecks} checks`
                    : `Measured across ${stats.totalChecks} checks`
                : 'Loading uptime stats...'}
            </p>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/60 border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-slate-400">Avg Response Time</CardTitle>
            <Zap className="h-4 w-4 text-amber-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-white">
              {stats && stats.totalChecks > 0 ? `${Math.round(stats.avgLatencyMs)} ms` : '--'}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">Arithmetic mean across pings</p>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/60 border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-slate-400">p95 Latency</CardTitle>
            <Radio className="h-4 w-4 text-indigo-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-indigo-300">
              {stats && stats.totalChecks > 0 ? `${Math.round(stats.p95LatencyMs)} ms` : '--'}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">95% of checks responded below this</p>
          </CardContent>
        </Card>

        <Card className="bg-slate-900/60 border-slate-800">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-slate-400">p99 Latency</CardTitle>
            <Clock className="h-4 w-4 text-purple-400" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-purple-300">
              {stats && stats.totalChecks > 0 ? `${Math.round(stats.p99LatencyMs)} ms` : '--'}
            </div>
            <p className="text-[11px] text-slate-500 mt-1">Peak tail latency threshold</p>
          </CardContent>
        </Card>
      </div>

      {/* Real-Time Telemetry Area Chart */}
      <Card className="border-slate-800 bg-slate-900/60">
        <CardHeader className="flex flex-row items-center justify-between pb-4">
          <div>
            <CardTitle className="text-base font-semibold text-white">
              Response Time Stream (ms)
            </CardTitle>
            <CardDescription className="text-xs text-slate-400 mt-0.5">
              Live latency timeline updating in real time as checks complete.
            </CardDescription>
          </div>
          <span
            className={`flex items-center gap-1.5 text-xs font-mono px-2 py-1 rounded-md border ${
              isConnected
                ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20'
                : 'text-amber-400 bg-amber-500/10 border-amber-500/20'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                isConnected ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
              }`}
            />
            {isConnected ? 'Live WebSockets' : 'WS Connecting...'}
          </span>
        </CardHeader>

        <CardContent>
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="latencyGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis
                  dataKey="time"
                  stroke="#64748b"
                  fontSize={10}
                  tickLine={false}
                />
                <YAxis
                  stroke="#64748b"
                  fontSize={10}
                  tickLine={false}
                  unit="ms"
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0f172a',
                    borderColor: '#334155',
                    borderRadius: '8px',
                    color: '#f8fafc',
                    fontSize: '12px',
                    boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.5)',
                  }}
                  formatter={(value) => [`${value ?? 0} ms`, 'Latency']}
                />
                <Area
                  type="monotone"
                  dataKey="latency"
                  stroke="#6366f1"
                  strokeWidth={2}
                  fillOpacity={1}
                  fill="url(#latencyGradient)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Recent Health Check Results Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <Card className="border-slate-800 bg-slate-900/60">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-white">
                Recent Ping Executions
              </CardTitle>
              <CardDescription className="text-xs text-slate-400">
                Latest 30 health checks recorded in PostgreSQL.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {checks.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  Awaiting first scheduled check execution...
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-slate-400 font-mono">
                        <th className="pb-2 font-medium">Status</th>
                        <th className="pb-2 font-medium">HTTP Code</th>
                        <th className="pb-2 font-medium">Response Time</th>
                        <th className="pb-2 font-medium text-right">Timestamp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-850">
                      {checks.slice(0, 10).map((chk) => (
                        <tr key={chk.id} className="hover:bg-slate-850/40 transition-colors">
                          <td className="py-2.5">
                            {chk.status === 'up' ? (
                              <span className="inline-flex items-center text-emerald-400 font-medium">
                                <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> UP
                              </span>
                            ) : (
                              <span className="inline-flex items-center text-rose-400 font-medium">
                                <XCircle className="h-3.5 w-3.5 mr-1" /> DOWN
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 font-mono text-slate-300">
                            {chk.statusCode ? `HTTP ${chk.statusCode}` : 'ERR'}
                          </td>
                          <td className="py-2.5 font-mono text-slate-200">
                            {chk.latencyMs} ms
                          </td>
                          <td className="py-2.5 font-mono text-slate-400 text-right">
                            {new Date(chk.checkedAt).toLocaleTimeString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Incidents Timeline Sidebar */}
        <div>
          <Card className="border-slate-800 bg-slate-900/60">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold text-white flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4 text-amber-400" /> Incident History
              </CardTitle>
              <CardDescription className="text-xs text-slate-400">
                Outages captured on this monitor.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {incidents.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  <CheckCircle2 className="h-8 w-8 text-emerald-500/40 mx-auto mb-2" />
                  No incidents recorded. Clean operational history!
                </div>
              ) : (
                <div className="space-y-3">
                  {incidents.map((inc) => (
                    <div
                      key={inc.id}
                      className="p-3 rounded-lg border border-slate-800 bg-slate-950/50 text-xs"
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-semibold text-rose-400 uppercase">
                          {inc.type}
                        </span>
                        {inc.resolvedAt ? (
                          <Badge variant="success" className="text-[10px] py-0">RESOLVED</Badge>
                        ) : (
                          <Badge variant="destructive" className="text-[10px] py-0">ACTIVE</Badge>
                        )}
                      </div>
                      <p className="text-slate-400 font-mono text-[11px] truncate">
                        {inc.cause || 'Target unreachable'}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-1 font-mono">
                        Started: {new Date(inc.startedAt).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
