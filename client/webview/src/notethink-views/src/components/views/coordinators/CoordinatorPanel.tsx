import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent, ReactElement } from "react";
import * as l10n from "@vscode/l10n";
import { COORDINATOR_SEND_MESSAGE_TYPE, vendorColour, vendorLabel, vendorMonogram } from "../../../lib/agentactivityops";
import { useAgentActivity, useAgentActivityDemand, useCoordinatorResult } from "../../../lib/activityhooks";
import { COORDINATOR_VENDOR_OPTIONS, convoyCountLabel, coordinatorResultMessage, coordinatorsInScope, coordinatorStateLabel, registryVendorName } from "../../../lib/coordinatorops";
import type { ActivityCoordinator } from "../../../types/AgentActivity";
import ConfirmModal from "../../ConfirmModal";
import styles from "./CoordinatorPanel.module.scss";

interface CoordinatorPanelProps {
    loaded_files: ReadonlyArray<string> | undefined;
    post_message: ((message: Record<string, unknown>) => void) | undefined;
}

/**
 * The coordinators in the Card drawer of a folder view: one row per agent whose repository
 * holds a file the view has loaded, so a folder holding several repositories lists each repository's
 * agent, and a view open on one repository lists the one agent that owns it. It draws nothing when no
 * coordinator is on record, and nothing at all where the host cannot read the coordinator files (a browser host).
 *
 * Each row names its coordinator's vendor as the vendor's two-letter mark and offers a drop-down to ask
 * for another. The drop-down asks, it does not switch: a pick opens a confirm, a confirmed pick posts the
 * vendor-change request and is held as pending, labelled as requested, until the coordinator reports that
 * vendor, and a refused request lets the drop-down fall back to the reported vendor.
 *
 * The panel only shows and asks. It never starts, stops or restarts an agent: the one thing it can do
 * is a message to an agent's mailbox, written only when the user presses Send. The host writes it; the
 * panel names the agent and nothing else.
 */
export default function CoordinatorPanel(props: CoordinatorPanelProps): ReactElement | null {
    useAgentActivityDemand(props.post_message, false);
    const snapshot = useAgentActivity();
    const coordinators = useMemo(() => coordinatorsInScope(snapshot?.coordinators ?? [], props.loaded_files), [snapshot, props.loaded_files]);
    // send forms are held above the rows, so a snapshot listing no coordinator cannot take an open form with it
    const [drafts, setDrafts] = useState<Readonly<Record<string, SendDraft>>>({});
    const changeDraft = useCallback((agent: string, change: Partial<SendDraft>): void => {
        setDrafts(held => ({ ...held, [agent]: { ...(held[agent] ?? EMPTY_DRAFT), ...change } }));
    }, []);
    if (coordinators.length === 0) { return null; }
    return (
        <section className={styles.panel} role="region" aria-label={l10n.t('Coordinators')} data-testid="coordinator-panel">
            {coordinators.map(coordinator => <CoordinatorRow key={coordinator.agent} coordinator={coordinator} post_message={props.post_message} draft={drafts[coordinator.agent] ?? EMPTY_DRAFT} onDraftChange={changeDraft} />)}
        </section>
    );
}

/**
 * One row's send form, held by the panel.
 * - send_open: whether the form is open
 * - text: the half-typed message
 */
interface SendDraft {
    send_open: boolean;
    text: string;
}

const EMPTY_DRAFT: SendDraft = { send_open: false, text: '' };

interface RowProps {
    coordinator: ActivityCoordinator;
    post_message: ((message: Record<string, unknown>) => void) | undefined;
    draft: SendDraft;
    onDraftChange: (agent: string, change: Partial<SendDraft>) => void;
}

function CoordinatorRow(props: RowProps): ReactElement {
    const { coordinator, post_message } = props;
    const { send_open, text } = props.draft;
    const { onDraftChange } = props;
    const setSendOpen = (update: (open: boolean) => boolean): void => onDraftChange(coordinator.agent, { send_open: update(send_open) });
    const setText = (next: string): void => onDraftChange(coordinator.agent, { text: next });
    // the vendor asked for, held until the coordinator reports it or the host refuses, and the pick awaiting its confirm
    const [pending_vendor, setPendingVendor] = useState<string | undefined>(undefined);
    const [confirm_vendor, setConfirmVendor] = useState<string | undefined>(undefined);
    const result = useCoordinatorResult();
    const own_result = result?.agent === coordinator.agent ? result : undefined;
    // a vendor from the coordinator is the answer to a change, so the held one is let go
    useEffect(() => { setPendingVendor(undefined); }, [coordinator.vendor]);
    // a refused vendor request lets the drop-down fall back to the reported vendor
    useEffect(() => {
        if (own_result?.request === 'vendor' && !own_result.ok) { setPendingVendor(undefined); }
    }, [own_result?.seq]);
    // a sent message is on its way, so the form empties
    useEffect(() => {
        if (own_result?.request === 'send' && own_result.ok) { setText(''); }
    }, [own_result?.seq]);
    function handleSend(event: FormEvent): void {
        event.preventDefault();
        post_message?.({ type: COORDINATOR_SEND_MESSAGE_TYPE, agent: coordinator.agent, body: text });
    }
    function handleVendorConfirm(): void {
        const vendor = confirm_vendor;
        setConfirmVendor(undefined);
        if (vendor === undefined) { return; }
        setPendingVendor(vendor);
        post_message?.({ type: COORDINATOR_SEND_MESSAGE_TYPE, agent: coordinator.agent, kind: 'vendor', vendor: registryVendorName(vendor) });
    }
    const message = own_result ? coordinatorResultMessage(own_result) : undefined;
    const convoys = coordinator.open_convoys.length;
    const shown_vendor = pending_vendor ?? coordinator.vendor;
    const vendor_options = COORDINATOR_VENDOR_OPTIONS.includes(shown_vendor) ? COORDINATOR_VENDOR_OPTIONS : [shown_vendor, ...COORDINATOR_VENDOR_OPTIONS];
    return (
        <div className={styles.row} data-testid="coordinator-row" data-agent={coordinator.agent} data-state={coordinator.state}>
            <div className={styles.rowHead}>
                <span className={styles.stateDot} data-state={coordinator.state} aria-hidden="true" />
                <span className={styles.agentName} data-testid="coordinator-name">{coordinator.agent}</span>
                <span className={styles.state} data-testid="coordinator-state">{coordinatorStateLabel(coordinator.state)}</span>
                {coordinator.story && <span className={styles.detail} data-testid="coordinator-story-now">{l10n.t('On story {0}', coordinator.story)}</span>}
                <span className={styles.vendorMark} style={{ color: vendorColour(coordinator.vendor) }} title={vendorLabel(coordinator.vendor)} data-testid="coordinator-vendor-mark" data-vendor={coordinator.vendor}>{vendorMonogram(coordinator.vendor)}</span>
                <select
                    className={styles.vendorSelect}
                    value={shown_vendor}
                    aria-label={l10n.t('Vendor for {0}', coordinator.agent)}
                    data-testid="coordinator-vendor-select"
                    onChange={event => setConfirmVendor(event.target.value)}
                >
                    {vendor_options.map(vendor => <option key={vendor} value={vendor}>{`${vendorMonogram(vendor)} ${vendorLabel(vendor)}`}</option>)}
                </select>
                {pending_vendor !== undefined && <span className={styles.detail} data-testid="coordinator-vendor-requested">{l10n.t('Requested: {0}', vendorLabel(pending_vendor))}</span>}
                {convoys > 0 && <span className={styles.detail} data-testid="coordinator-convoys">{convoyCountLabel(convoys)}</span>}
                <span className={styles.actions}>
                    <button type="button" className={styles.action} aria-expanded={send_open} data-testid="coordinator-send-toggle" onClick={() => setSendOpen(open => !open)}>{l10n.t('Send to agent')}</button>
                </span>
            </div>
            {send_open && (
                <form className={styles.sendForm} onSubmit={handleSend} data-testid="coordinator-send-form">
                    <textarea
                        className={styles.sendText}
                        rows={3}
                        value={text}
                        aria-label={l10n.t('Message for {0}', coordinator.agent)}
                        data-testid="coordinator-send-text"
                        onChange={event => setText(event.target.value)}
                    />
                    <button type="submit" className={styles.action} disabled={text.trim().length === 0} data-testid="coordinator-send-submit">{l10n.t('Send')}</button>
                </form>
            )}
            <ConfirmModal
                opened={confirm_vendor !== undefined}
                title={l10n.t('Change vendor')}
                message={l10n.t('Ask {0} to restart in {1}?', coordinator.agent, confirm_vendor === undefined ? '' : vendorLabel(confirm_vendor))}
                onConfirm={handleVendorConfirm}
                onCancel={() => setConfirmVendor(undefined)}
            />
            <div className={styles.status} role="status" aria-live="polite" data-testid="coordinator-status" data-code={own_result?.code}>{message}</div>
        </div>
    );
}
