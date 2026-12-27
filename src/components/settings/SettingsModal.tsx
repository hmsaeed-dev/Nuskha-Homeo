'use client';

import React, { useState } from 'react';
import {
  Keyboard,
  Building2,
  Sliders,
  Search,
  Volume2,
  RotateCcw,
  Download,
  CheckCircle2,
  UserRound,
  List,
  FileText,
  Phone,
  MapPin,
  Coins,
  CircleDollarSign,
  CalendarDays,
  Clock3,
  Settings,
  Info,
  Trash2,
} from 'lucide-react';
import { SettingsTab, useSettingsContext } from '@/context/SettingsContext';
import { fetchVisits } from '@/hooks/useVisits';
import { downloadCsv } from '@/utils/csv';
import { playSuccessChime } from '@/utils/sound';
import { FOLLOW_UP_REACTIONS } from '@/constants/vocab';
import { AboutPanel } from './AboutPanel';
import { CLINIC_CONFIG, type ClinicConfig } from '@/config/clinic.config';
import {
  ConfirmDialog,
  Modal,
  ModalBody,
  ModalError,
  ModalField,
  ModalFooter,
  modalInputClass,
} from '@/components/ui/modal';
import { Button } from '@/components/ui/Button';
import { StatefulButton } from '@/components/ui/StatefulButton';
import { ActiveIndicator, INDICATOR_HOST, IndicatorGroup } from '@/components/motion';
import { AmountInput } from '@/components/ui/AmountInput';

const TABS: ReadonlyArray<{
  id: SettingsTab;
  label: string;
  icon: typeof Keyboard;
}> = [
  { id: 'shortcuts', label: 'Shortcuts', icon: Keyboard },
  { id: 'clinic', label: 'Clinic Profile', icon: Building2 },
  { id: 'preferences', label: 'Experience & Data', icon: Sliders },
  { id: 'about', label: 'About', icon: Info },
];

const secondaryRowClass =
  'p-4 rounded-xl bg-brand-surface flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-3';
const rowIconClass =
  'w-10 h-10 rounded-full bg-brand-primary-container text-brand-primary-dark flex items-center justify-center shrink-0';

interface ShortcutItem {
  id: string;
  category: 'Navigation' | 'Search' | 'Consultation' | 'Autocomplete';
  keys: string[];
  description: string;
  context: string;
}

const SHORTCUT_LIST: ShortcutItem[] = [
  // Navigation
  {
    id: 'f1',
    category: 'Navigation',
    keys: ['F1'],
    description: 'Open OPD',
    context: 'Global',
  },
  {
    id: 'f2',
    category: 'Navigation',
    keys: ['F2'],
    description: 'Register a new patient',
    context: 'Global',
  },
  {
    id: 'f3',
    category: 'Navigation',
    keys: ['F3'],
    description: 'Open Analytics',
    context: 'Global',
  },
  {
    id: 'f7',
    category: 'Navigation',
    keys: ['F7'],
    description: 'Open Medicines',
    context: 'Global',
  },
  {
    id: 'help',
    category: 'Navigation',
    keys: ['?'],
    description: 'Open Settings and shortcuts',
    context: 'Global',
  },
  {
    id: 'esc',
    category: 'Navigation',
    keys: ['Esc'],
    description: 'Close a pop-up or list',
    context: 'Global',
  },

  // Search
  {
    id: 'search-alt-s',
    category: 'Search',
    keys: ['Alt', 'S'],
    description: 'Go to patient search',
    context: 'OPD Workspace',
  },
  {
    id: 'search-slash',
    category: 'Search',
    keys: ['/'],
    description: 'Go to patient search (when not typing)',
    context: 'OPD Workspace',
  },
  {
    id: 'search-pick',
    category: 'Search',
    keys: ['↓', '↑'],
    description: 'Move through matching patients; Enter opens or registers',
    context: 'Patient Search',
  },

  // Consultation
  {
    id: 'save-next',
    category: 'Consultation',
    keys: ['Ctrl', '↵'],
    description: 'Save the consultation and go to the next patient',
    context: 'OPD Workspace',
  },
  {
    id: 'repeat-last',
    category: 'Consultation',
    keys: ['Alt', 'R'],
    description: 'Repeat the last prescription',
    context: 'OPD Workspace',
  },
  {
    id: 'add-row',
    category: 'Consultation',
    keys: ['Alt', 'A'],
    description: 'Add a medicine',
    context: 'OPD Workspace',
  },
  ...FOLLOW_UP_REACTIONS.map((reaction) => ({
    id: `rx-${reaction.shortcut}`,
    category: 'Consultation' as const,
    keys: [reaction.shortcut],
    description: `Set the reaction to ${reaction.label}`,
    context: 'OPD Workspace',
  })),

  // Autocomplete
  {
    id: 'auto-down',
    category: 'Autocomplete',
    keys: ['↓', '↑'],
    description: 'Move through medicine suggestions',
    context: 'Medicine Input',
  },
  {
    id: 'auto-enter',
    category: 'Autocomplete',
    keys: ['Enter'],
    description: 'Choose the highlighted medicine',
    context: 'Medicine Input',
  },
];

export const SettingsModal: React.FC = () => {
  const {
    isSettingsOpen,
    closeSettings,
    activeTab,
    setActiveTab,
    clinicConfig: savedConfig,
    saveClinicSettings,
    audioChimeEnabled,
    setAudioChimeEnabled,
    singleKeyShortcutsEnabled,
    setSingleKeyShortcutsEnabled,
    resetToDefaults,
    settingsError,
    isSavingSettings,
    showSavedFeedback,
  } = useSettingsContext();

  // What has been typed but not saved. Nothing is stored until Save Changes.
  const [clinicEdits, setClinicEdits] = useState<Partial<ClinicConfig>>({});
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isDiscardOpen, setIsDiscardOpen] = useState(false);
  const clinicConfig = { ...savedConfig, ...clinicEdits };
  const hasUnsavedEdits = JSON.stringify(clinicConfig) !== JSON.stringify(savedConfig);
  const updateClinicConfig = (updates: Partial<ClinicConfig>) => {
    setSaveError(null);
    setClinicEdits((prev) => ({ ...prev, ...updates }));
  };

  const [exportState, setExportState] = useState<'idle' | 'busy' | 'failed'>('idle');

  const [shortcutSearch, setShortcutSearch] = useState('');
  const [pendingReset, setPendingReset] = useState<'clinic' | 'all' | null>(null);
  // Keeps the wording steady while the confirmation fades out.
  const [resetScope, setResetScope] = useState<'clinic' | 'all'>('all');
  const durationOptionsKey = savedConfig.availableCourseDurations.join(', ');
  const courseDurationValues = Array.from(
    new Set([...clinicConfig.availableCourseDurations, clinicConfig.defaultCourseDays])
  ).sort((a, b) => a - b);
  const [syncedDurationKey, setSyncedDurationKey] = useState(durationOptionsKey);
  const [durationOptionsInput, setDurationOptionsInput] = useState(durationOptionsKey);

  // Render-time state adjustment keeps the draft in step with settings loaded
  // from the database without an extra cascading effect render.
  if (durationOptionsKey !== syncedDurationKey) {
    setSyncedDurationKey(durationOptionsKey);
    setDurationOptionsInput(durationOptionsKey);
  }

  const changeDurationOptions = (text: string) => {
    setDurationOptionsInput(text);
    const days = text
      .split(',')
      .map((value) => Number(value.trim()))
      .filter((value) => Number.isInteger(value) && value >= 1 && value <= 365);
    updateClinicConfig({
      availableCourseDurations:
        days.length > 0
          ? Array.from(new Set(days)).sort((a, b) => a - b)
          : savedConfig.availableCourseDurations,
    });
  };
  const tidyDurationOptions = () =>
    setDurationOptionsInput(clinicConfig.availableCourseDurations.join(', '));

  // Filter shortcuts
  const filteredShortcuts = SHORTCUT_LIST.filter(
    (item) =>
      item.description.toLowerCase().includes(shortcutSearch.toLowerCase()) ||
      item.keys.some((k) => k.toLowerCase().includes(shortcutSearch.toLowerCase())) ||
      item.category.toLowerCase().includes(shortcutSearch.toLowerCase())
  );

  const dropEdits = () => {
    setClinicEdits({});
    setSaveError(null);
    setDurationOptionsInput(durationOptionsKey);
  };

  const saveClinicChanges = async (changes: Partial<ClinicConfig>) => {
    const problem = await saveClinicSettings(changes);
    if (problem) setSaveError(problem);
    else dropEdits();
    return !problem;
  };

  const handleSaveClinicSettings = async () => {
    if (await saveClinicChanges(clinicEdits)) closeSettings();
  };

  const requestClose = () => {
    if (hasUnsavedEdits) setIsDiscardOpen(true);
    else {
      dropEdits();
      closeSettings();
    }
  };

  const confirmDiscard = () => {
    setIsDiscardOpen(false);
    dropEdits();
    closeSettings();
  };

  const askReset = (scope: 'clinic' | 'all') => {
    setResetScope(scope);
    setPendingReset(scope);
  };

  const confirmReset = () => {
    if (pendingReset === 'clinic') void saveClinicChanges(CLINIC_CONFIG);
    else {
      dropEdits();
      void resetToDefaults();
    }
    setPendingReset(null);
  };

  const handleExportCSV = async () => {
    setExportState('busy');
    try {
      const visits = await fetchVisits();
      const rows = [
        ['Patient Name', 'Relation', 'Locality', 'Phone', 'Date', 'Token', 'Result', 'Fee', 'Status'],
        ...visits.map((v) => [
          v.patientName,
          `${v.relationType} ${v.relativeName}`,
          v.locality,
          v.phone,
          v.date,
          String(v.tokenNo),
          v.reaction,
          String(v.fee),
          v.feeStatus,
        ]),
      ];
      downloadCsv(
        `nuskha-opd-register-${new Date().toISOString().split('T')[0]}.csv`,
        rows.map((e) => e.map((val) => `"${val}"`).join(',')).join('\n')
      );
      setExportState('idle');
    } catch (err) {
      console.error('Exporting the register failed:', err);
      setExportState('failed');
    }
  };

  const textField = (
    id: string,
    label: string,
    icon: typeof Keyboard,
    value: string,
    onChange: (value: string) => void
  ) => (
    <ModalField label={label} htmlFor={id} icon={icon}>
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={modalInputClass}
      />
    </ModalField>
  );

  return (
    <>
      <Modal
        isOpen={isSettingsOpen}
        onClose={requestClose}
        isBusy={isSavingSettings}
        title="Settings"
        subtitle="Shortcuts, clinic details and preferences"
        icon={Settings}
        size="xl"
        className="h-[720px]"
      >
        <div className="min-h-0 flex-1 flex flex-col md:flex-row">
          <IndicatorGroup
            as="nav"
            aria-label="Settings sections"
            className="shrink-0 grid grid-cols-2 sm:grid-cols-4 md:flex md:flex-col gap-1.5 px-5 sm:px-8 py-4 md:w-64 md:px-5 md:py-6 border-b md:border-b-0 md:border-r border-border-subtle"
          >
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-current={activeTab === id ? 'page' : undefined}
                onClick={() => setActiveTab(id)}
                className={`h-11 shrink-0 px-3 md:px-4 rounded-xl flex items-center gap-2.5 text-left leading-tight text-sm font-semibold press cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary ${INDICATOR_HOST} ${
                  activeTab === id
                    ? 'text-white'
                    : 'text-content-primary hover:bg-brand-surface'
                }`}
              >
                {activeTab === id && (
                  <ActiveIndicator className="bg-brand-primary" />
                )}
                <Icon className="w-4 h-4" />
                {label}
              </button>
            ))}
          </IndicatorGroup>

          <ModalBody>
            {(saveError ?? settingsError) && <ModalError>{saveError ?? settingsError}</ModalError>}

            <div key={activeTab} className="content-enter flex flex-col gap-6">
              {activeTab === 'shortcuts' && (
                <>
                  <div className="relative">
                    <Search className="w-5 h-5 text-brand-primary absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      aria-label="Filter shortcuts"
                      value={shortcutSearch}
                      onChange={(e) => setShortcutSearch(e.target.value)}
                      placeholder="Filter shortcuts, e.g. F2, save, search"
                      className={modalInputClass}
                    />
                  </div>
                  {(['Navigation', 'Search', 'Consultation', 'Autocomplete'] as const).map((cat) => {
                    const items = filteredShortcuts.filter((item) => item.category === cat);
                    if (items.length === 0) return null;
                    return (
                      <section key={cat}>
                        <h3 className="text-base font-semibold leading-5 border-l-[3px] border-brand-primary pl-2 mb-1">
                          {cat}
                        </h3>
                        <ul className="divide-y divide-border-subtle/60">
                          {items.map((item) => (
                            <li key={item.id} className="py-2.5 flex items-center justify-between gap-4">
                              <span className="text-sm font-medium">{item.description}</span>
                              <span className="flex items-center gap-1 shrink-0">
                                {item.keys.map((k) => (
                                  <kbd
                                    key={k}
                                    className="px-2 py-1 rounded-lg text-xs font-mono font-bold bg-brand-surface border border-border-subtle min-w-8 text-center"
                                  >
                                    {k}
                                  </kbd>
                                ))}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    );
                  })}
                </>
              )}

              {activeTab === 'clinic' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {textField('clinic-title', 'Clinic Name', Building2, clinicConfig.name, (name) =>
                    updateClinicConfig({ name })
                  )}
                  {textField('clinic-doctor', 'Doctor Name', UserRound, clinicConfig.doctorName, (doctorName) =>
                    updateClinicConfig({ doctorName })
                  )}
                  {textField('clinic-subtitle', 'Subtitle', List, clinicConfig.subtitle, (subtitle) =>
                    updateClinicConfig({ subtitle })
                  )}
                  {textField(
                    'clinic-license',
                    'License / Registration',
                    FileText,
                    clinicConfig.licenseNumber || '',
                    (licenseNumber) => updateClinicConfig({ licenseNumber })
                  )}
                  {textField('clinic-phone', 'Contact', Phone, clinicConfig.phone || '', (phone) =>
                    updateClinicConfig({ phone })
                  )}
                  {textField('clinic-address', 'Address', MapPin, clinicConfig.address || '', (address) =>
                    updateClinicConfig({ address })
                  )}
                  <ModalField label="Default Fee" htmlFor="clinic-default-fee" icon={Coins}>
                    <AmountInput
                      id="clinic-default-fee"
                      value={clinicConfig.defaultConsultationFee}
                      onValueChange={(defaultConsultationFee) =>
                        updateClinicConfig({ defaultConsultationFee })
                      }
                      className={modalInputClass}
                    />
                  </ModalField>
                  <ModalField label="Currency Symbol" htmlFor="clinic-currency" icon={CircleDollarSign}>
                    <input
                      id="clinic-currency"
                      type="text"
                      list="clinic-currency-options"
                      value={clinicConfig.currency}
                      onChange={(e) => updateClinicConfig({ currency: e.target.value })}
                      className={modalInputClass}
                    />
                    <datalist id="clinic-currency-options">
                      {['Rs.', '$', '€', '£', '₹'].map((symbol) => (
                        <option key={symbol} value={symbol} />
                      ))}
                    </datalist>
                  </ModalField>
                  <ModalField label="Default Course (Days)" htmlFor="clinic-course-days" icon={CalendarDays}>
                    <select
                      id="clinic-course-days"
                      value={clinicConfig.defaultCourseDays}
                      onChange={(e) => updateClinicConfig({ defaultCourseDays: Number(e.target.value) })}
                      className={modalInputClass}
                    >
                      {courseDurationValues.map((days) => (
                        <option key={days} value={days}>
                          {days}
                        </option>
                      ))}
                    </select>
                  </ModalField>
                  <ModalField
                    label="Course Options (Days)"
                    htmlFor="course-duration-options"
                    icon={Clock3}
                    hint="Separate with commas"
                  >
                    <input
                      id="course-duration-options"
                      type="text"
                      value={durationOptionsInput}
                      onChange={(e) => changeDurationOptions(e.target.value)}
                      onBlur={tidyDurationOptions}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          tidyDurationOptions();
                        }
                      }}
                      placeholder="3, 7, 15, 21, 30"
                      className={modalInputClass}
                    />
                  </ModalField>
                </div>
              )}

              {activeTab === 'preferences' && (
                <div className="flex flex-col gap-3">
                  <div className={secondaryRowClass}>
                    <span className={rowIconClass}>
                      <Volume2 className="w-5 h-5" />
                    </span>
                    <label htmlFor="pref-audio" className="flex-1 basis-40 cursor-pointer">
                      <span className="block text-base font-semibold">Confirmation sounds</span>
                      <span className="block text-sm text-content-secondary">
                        Play a short tone on save, registration, settled dues and errors
                      </span>
                    </label>
                    <Button size="sm" onClick={playSuccessChime}>
                      Test
                    </Button>
                    <input
                      id="pref-audio"
                      type="checkbox"
                      checked={audioChimeEnabled}
                      onChange={(e) => setAudioChimeEnabled(e.target.checked)}
                      className="w-5 h-5 accent-brand-primary cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                    />
                  </div>

                  <div className={secondaryRowClass}>
                    <span className={rowIconClass}>
                      <Keyboard className="w-5 h-5" />
                    </span>
                    <label htmlFor="pref-single-key" className="flex-1 basis-40 cursor-pointer">
                      <span className="block text-base font-semibold">Single-key reactions</span>
                      <span className="block text-sm text-content-secondary">
                        Use keys 1 to 3 without holding Alt
                      </span>
                    </label>
                    <input
                      id="pref-single-key"
                      type="checkbox"
                      checked={singleKeyShortcutsEnabled}
                      onChange={(e) => setSingleKeyShortcutsEnabled(e.target.checked)}
                      className="w-5 h-5 accent-brand-primary cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
                    />
                  </div>

                  <div className={secondaryRowClass}>
                    <span className={rowIconClass}>
                      <Download className="w-5 h-5" />
                    </span>
                    <div className="flex-1 basis-40">
                      <span className="block text-base font-semibold">Export register</span>
                      <span className="block text-sm text-content-secondary">
                        {exportState === 'failed'
                          ? 'The register could not be exported. Please try again.'
                          : 'Download every recorded visit as a CSV spreadsheet'}
                      </span>
                    </div>
                    <StatefulButton
                      size="sm"
                      onClick={() => void handleExportCSV()}
                      status={exportState === 'busy' ? 'loading' : 'idle'}
                      loadingLabel="Exporting…"
                    >
                      Export CSV
                    </StatefulButton>
                  </div>
                </div>
              )}

              {activeTab === 'about' && <AboutPanel />}
            </div>
          </ModalBody>
        </div>

        <ModalFooter>
          {(activeTab === 'clinic' || activeTab === 'preferences') && (
            <button
              type="button"
              onClick={() => askReset(activeTab === 'clinic' ? 'clinic' : 'all')}
              className="mr-auto h-11 px-2 -ml-2 rounded-xl inline-flex items-center gap-2 text-sm font-semibold text-content-secondary hover:text-reaction-aggravated transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
            >
              <RotateCcw className="w-4 h-4" />
              {activeTab === 'clinic' ? 'Reset clinic profile' : 'Reset all settings'}
            </button>
          )}
          {showSavedFeedback && !saveError && !settingsError && (
            <span
              role="status"
              className="content-enter inline-flex items-center gap-1.5 text-sm font-semibold text-reaction-improved"
            >
              <CheckCircle2 className="w-4 h-4" /> Saved
            </span>
          )}
          {activeTab === 'clinic' ? (
            <>
              <Button disabled={isSavingSettings} onClick={requestClose}>
                Cancel
              </Button>
              <StatefulButton
                variant="primary"
                status={isSavingSettings ? 'loading' : 'idle'}
                loadingLabel="Saving…"
                disabled={!hasUnsavedEdits}
                onClick={() => void handleSaveClinicSettings()}
              >
                Save Changes
              </StatefulButton>
            </>
          ) : (
            <Button variant="primary" onClick={requestClose}>
              Done
            </Button>
          )}
        </ModalFooter>
      </Modal>

      <ConfirmDialog
        isOpen={pendingReset !== null}
        onClose={() => setPendingReset(null)}
        onConfirm={confirmReset}
        icon={RotateCcw}
        title={resetScope === 'clinic' ? 'Reset clinic profile?' : 'Reset all settings?'}
        message={
          resetScope === 'clinic'
            ? 'Clinic details, fee and course options will return to their defaults.'
            : 'Clinic details, fee, course options, sounds and shortcut preferences will return to their defaults.'
        }
        confirmLabel="Reset"
      />
      <ConfirmDialog
        isOpen={isDiscardOpen}
        onClose={() => setIsDiscardOpen(false)}
        onConfirm={confirmDiscard}
        icon={Trash2}
        title="Discard your changes?"
        message="The changes to the clinic profile have not been saved."
        confirmLabel="Discard"
      />
    </>
  );
};
