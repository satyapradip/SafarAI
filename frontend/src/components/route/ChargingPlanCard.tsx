'use client';

import React from 'react';
import Link from 'next/link';
import {
  CHARGING_UI_COPY,
  CONNECTOR_EVIDENCE_LABELS,
  availabilityDisplay,
  candidateReasonLabels,
  candidateRoutePositionApproximate,
  chargeTimeDisplay,
  dataAgeDisplay,
  detourDisplay,
  distanceFromRouteDisplay,
  moneyDisplay,
  sourceDisplay,
  tariffDisplay,
  type ChargingAvailability,
  type ChargingCandidate,
  type ChargingRejectionSummary,
  type ChargingStop,
  type ChargingUiState,
  type Provenance,
} from '@safarai/types';
import { AlertTriangle, BatteryCharging, CheckCircle2, Clock, HelpCircle, Info, Plug, Route as RouteIcon } from 'lucide-react';
import { SOURCE_TYPE_LABELS, isTestFixtureSource, stationDetailsHref } from '@/lib/station-display';

/**
 * The canonical charging result (B5, DEC-054). Renders a `ChargingUiState` from
 * `deriveChargingUiState()` and nothing else: no charging facts are derived here, and candidates are
 * never shown as stops.
 */

/** An unconfigured provider is not a temporary outage, so it gets its own wording (same UI state). */
const PROVIDER_NOT_CONFIGURED_COPY = 'Live charger data is not configured.';
const STALE_COPY = 'This charging result may be out of date.';
const NOT_REQUIRED_COPY = 'No charging stop is needed to arrive above your minimum reserve.';

interface ChargingPlanCardProps {
  needsChargeEstimate?: boolean;
  state: ChargingUiState;
  /** Focus the connector input. The prompt button is shown only with `promptForConnectors` and this callback. */
  onEnterConnectors?: () => void;
  /** Where to plan with a real vehicle (VEHICLE_INPUTS_UNCONFIRMED). */
  plannerHref?: string;
}

function Shell({ tone, children, kind }: { tone: 'neutral' | 'warn' | 'ok'; children: React.ReactNode; kind: string }) {
  const toneClass =
    tone === 'warn' ? 'border-amber-200 bg-amber-50/60' : tone === 'ok' ? 'border-emerald-200 bg-surface' : 'border-slate-200/90 bg-surface';
  return (
    <section
      data-testid="charging-plan-card"
      data-charging-state={kind}
      aria-label="Charging plan"
      className={`p-5 rounded-2xl border shadow-soft-float space-y-4 ${toneClass}`}
    >
      {children}
    </section>
  );
}

function Header({ icon, title, children }: { icon: React.ReactNode; title: string; children?: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <div className="shrink-0 mt-0.5">{icon}</div>
      <div className="text-sm">
        <h3 className="font-bold text-slate-900">{title}</h3>
        {children && <div className="mt-0.5 text-slate-700">{children}</div>}
      </div>
    </div>
  );
}

function AvailabilityLine({ availability, now }: { availability: ChargingAvailability; now: Date }) {
  const a = availabilityDisplay(availability);
  if (!a.known) {
    return (
      <div data-testid="charging-availability-unknown" className="flex items-center gap-1.5 text-xs text-slate-500 italic">
        <HelpCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{a.text}</span>
      </div>
    );
  }
  const age = dataAgeDisplay(a.observedAt, now, 'OBSERVED');
  return (
    <div data-testid="charging-availability-known" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-700">
      <span className="font-semibold">Availability: {a.text}</span>
      {a.counts && <span>({a.counts})</span>}
      {age && <span className="text-slate-500">· {age}</span>}
      {a.stale && <span className="text-amber-700 font-semibold">· may be out of date</span>}
    </div>
  );
}

function SourceLine({ provenance, now }: { provenance: Provenance; now: Date }) {
  const s = sourceDisplay(provenance);
  const age = dataAgeDisplay(s.time, now, s.timeKind);
  return (
    <div className="text-xs text-slate-500" data-testid="charging-source">
      Source: <span className="font-semibold text-slate-700">{s.sourceName}</span>
      {' '}({SOURCE_TYPE_LABELS[s.sourceType]}
      {s.sourceType === 'USER_REPORTED' && ', not verified'}
      {isTestFixtureSource(s.sourceName) && ', test record, not real station data'})
      {age && <span> · {age}</span>}
    </div>
  );
}

/** Link to the station's details page. Opening it does not make a candidate a stop. */
function StationDetailsLink({ stationId, stationName }: { stationId: string; stationName: string }) {
  return (
    <Link
      href={stationDetailsHref(stationId)}
      className="inline-flex min-h-[24px] items-center text-xs font-semibold text-azure-700 hover:text-azure-800 underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-azure-500 rounded-sm"
      data-testid="charging-station-details-link"
    >
      Station details<span className="sr-only">: {stationName}</span>
    </Link>
  );
}

function StopItem({ stop, now }: { stop: ChargingStop; now: Date }) {
  const time = chargeTimeDisplay(stop);
  const cost = moneyDisplay(stop.estimatedCost);
  const tariff = tariffDisplay(stop.tariff);
  return (
    <li data-testid="charging-stop" className="p-4 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">
          Stop {stop.sequence}
        </span>
        <span className="text-sm font-bold text-slate-900">{stop.stationName}</span>
        <span className="text-xs text-slate-600">{stop.networkName}</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-[12px] text-slate-700">
        <div>
          Charging power: <strong>{stop.stationPowerKw} kW</strong> · Connector: <strong>{stop.connectorType}</strong>
        </div>
        <div>
          Battery: <strong>~{Math.round(stop.arrivalSocPercent.value)}%</strong> on arrival →{' '}
          <strong>{stop.departureSocPercent}%</strong>
        </div>
        <div className="flex items-center gap-1" data-testid="charging-stop-charge-time">
          <Clock className="w-3.5 h-3.5 text-slate-500" />
          <span>
            <strong>{time.text}</strong>
            {time.lowerBound && <span className="text-slate-500"> ({time.lowerBound})</span>}
          </span>
        </div>
        <div>
          Cost: <strong>{cost ?? 'Unknown'}</strong>
          {tariff && <span className="text-slate-500"> · tariff {tariff}</span>}
        </div>
        <div className="text-slate-600">{distanceFromRouteDisplay(stop.distanceFromRouteMeters)}</div>
        <div className="text-slate-600">{detourDisplay(stop.detourDistanceMeters)}</div>
      </div>
      {time.assumesStationPower && (
        <p className="text-xs text-slate-500">
          The charging time assumes your vehicle accepts the station&apos;s full power; it is an estimate, not a guarantee.
        </p>
      )}
      <AvailabilityLine availability={stop.availability} now={now} />
      <SourceLine provenance={stop.provenance} now={now} />
      <StationDetailsLink stationId={stop.stationId} stationName={stop.stationName} />
    </li>
  );
}

function CandidateItem({ candidate, now }: { candidate: ChargingCandidate; now: Date }) {
  return (
    <li data-testid="charging-candidate" className="p-3 rounded-xl border border-dashed border-slate-300 bg-surface space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">
          {CHARGING_UI_COPY.candidateHeading}
        </span>
        <span className="text-sm font-semibold text-slate-800">{candidate.stationName}</span>
        <span className="text-xs text-slate-500">{candidate.networkName}</span>
      </div>
      <div className="text-xs text-slate-600">
        {distanceFromRouteDisplay(candidate.distanceFromRouteMeters)}
        {candidateRoutePositionApproximate(candidate) && ' · position along the route is approximate'}
      </div>
      <div className="text-xs text-slate-600">Connectors: {CONNECTOR_EVIDENCE_LABELS[candidate.connectorEvidence]}</div>
      <ul className="text-xs text-slate-600 list-disc pl-4">
        {candidateReasonLabels(candidate).map((reason) => (
          <li key={reason}>{reason}</li>
        ))}
      </ul>
      <AvailabilityLine availability={candidate.availability} now={now} />
      <SourceLine provenance={candidate.provenance} now={now} />
      <StationDetailsLink stationId={candidate.stationId} stationName={candidate.stationName} />
    </li>
  );
}

function RejectedSummary({ rejected }: { rejected: ChargingRejectionSummary }) {
  const parts = [
    [rejected.incompatibleConnector, 'with no connector your vehicle supports'],
    [rejected.unreachableWithReserve, 'not reachable above your minimum reserve'],
    [rejected.missingPowerData, 'with unknown charging power'],
    [rejected.missingConnectorData, 'with unverified or missing connector data'],
  ] as const;
  const shown = parts.filter(([count]) => count > 0);
  if (shown.length === 0) return null;
  return (
    <ul className="text-xs text-slate-600 list-disc pl-4" data-testid="charging-rejected-summary">
      {shown.map(([count, label]) => (
        <li key={label}>
          {count} station{count === 1 ? '' : 's'} {label}
        </li>
      ))}
    </ul>
  );
}

export function ChargingPlanCard({ state, needsChargeEstimate, onEnterConnectors, plannerHref = '/routes/planner' }: ChargingPlanCardProps) {
  if (state.kind === 'NOT_APPLICABLE') return null;
  const now = new Date();

  const requiredWarning = state.requiredWithoutStop && (
    <div
      role="alert"
      data-testid="charging-required-without-stop"
      className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 flex items-start gap-2 text-sm font-semibold"
    >
      <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
      <span>{CHARGING_UI_COPY.requiredWithoutStop}</span>
    </div>
  );
  const staleNote = state.stale && (
    <p data-testid="charging-stale" className="text-xs font-semibold text-amber-700">
      {STALE_COPY}
    </p>
  );

  switch (state.kind) {
    case 'NOT_REQUIRED':
      return (
        <Shell tone="ok" kind={state.kind}>
          {requiredWarning}
          <Header icon={<CheckCircle2 className="w-5 h-5 text-emerald-600" />} title="No charging stop needed">
            {NOT_REQUIRED_COPY}
          </Header>
          {staleNote}
        </Shell>
      );

    case 'STOPS_PLANNED':
      return (
        <Shell tone="ok" kind={state.kind}>
          {requiredWarning}
          <Header
            icon={<BatteryCharging className="w-5 h-5 text-emerald-600" />}
            title={`Recommended charging stop${state.stops.length > 1 ? 's' : ''}`}
          >
            Estimated battery at the destination: ~{Math.round(state.finalArrivalSocPercent.value)}%.
          </Header>
          {staleNote}
          <ol className="space-y-3">
            {state.stops.map((stop) => (
              <StopItem key={stop.stationId} stop={stop} now={now} />
            ))}
          </ol>
        </Shell>
      );

    case 'NO_COMPATIBLE_STATION':
      return (
        <Shell tone="warn" kind={state.kind}>
          {requiredWarning}
          <Header icon={<Plug className="w-5 h-5 text-amber-600" />} title="No compatible charger">
            {state.message}
          </Header>
          {staleNote}
          <RejectedSummary rejected={state.rejected} />
        </Shell>
      );

    case 'COMPATIBILITY_UNKNOWN':
      return (
        <Shell tone="warn" kind={state.kind}>
          {requiredWarning}
          <Header icon={<HelpCircle className="w-5 h-5 text-amber-600" />} title="Charger compatibility unknown">
            {state.message}
          </Header>
          {staleNote}
          {state.promptForConnectors && onEnterConnectors && (
            <button
              type="button"
              data-testid="charging-enter-connectors"
              onClick={onEnterConnectors}
              className="px-3 py-1.5 rounded-xl bg-obsidian text-white text-xs font-bold hover:bg-obsidian-panel"
            >
              Enter vehicle connectors
            </button>
          )}
          {state.candidates.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600">Not confirmed stops</h4>
              <ul className="space-y-2">
                {state.candidates.map((candidate) => (
                  <CandidateItem key={candidate.stationId} candidate={candidate} now={now} />
                ))}
              </ul>
            </div>
          )}
          <RejectedSummary rejected={state.rejected} />
        </Shell>
      );

    case 'CHARGER_DATA_UNAVAILABLE': {
      const notConfigured = state.code === 'PROVIDER_NOT_CONFIGURED';
      return (
        <Shell tone="warn" kind={state.kind}>
          {requiredWarning}
          <Header icon={<Info className="w-5 h-5 text-amber-600" />} title="Charger data unavailable">
            {notConfigured ? PROVIDER_NOT_CONFIGURED_COPY : state.message}
            {!notConfigured && state.retryable === true && ' Try recalculating the route.'}
          </Header>
        </Shell>
      );
    }

    case 'NEED_UNDETERMINED':
      return (
        <Shell tone="warn" kind={state.kind}>
          {requiredWarning}
          <Header icon={<HelpCircle className="w-5 h-5 text-amber-600" />} title={needsChargeEstimate ? 'Plan for charging along the route' : 'Charging need not determined'}>
            {needsChargeEstimate
              ? 'The battery estimate falls below your reserve or reaches zero. Without elevation data, SafarAI cannot confirm charging stops. Verify suitable chargers and backups before leaving.'
              : state.message + ' Do not assume the trip can be completed without a charging stop.'}
          </Header>
        </Shell>
      );

    case 'ENGINE_ERROR':
      return (
        <Shell tone="warn" kind={state.kind}>
          {requiredWarning}
          <Header icon={<AlertTriangle className="w-5 h-5 text-amber-600" />} title="Charging not calculated">
            {state.message}
            {state.retryable && ' Try recalculating the route.'}
          </Header>
        </Shell>
      );

    case 'VEHICLE_INPUTS_UNCONFIRMED':
      return (
        <Shell tone="neutral" kind={state.kind}>
          <Header icon={<Info className="w-5 h-5 text-slate-500" />} title="Charging not confirmed">
            {state.message}
          </Header>
          <Link
            href={plannerHref}
            data-testid="charging-open-route-planner"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-obsidian text-white text-xs font-bold hover:bg-obsidian-panel"
          >
            <RouteIcon className="w-3.5 h-3.5" />
            Open the Route Planner
          </Link>
        </Shell>
      );

    case 'INVALID':
      return (
        <Shell tone="warn" kind={state.kind}>
          {requiredWarning}
          <Header icon={<AlertTriangle className="w-5 h-5 text-amber-600" />} title="Charging result unavailable">
            {state.message}
          </Header>
        </Shell>
      );
  }
}
