import { useState } from 'react';
import { useT } from '@/hooks/useT';
import { useBlockerPresence } from '../blocker';
import { mergeSites, parseSites, SUGGESTED_SITES } from '../domain/blocklist';
import { setFocusPreferences, useFocusPreferences } from '../store';
import { Row } from './ModeSettings';

/** Where the packed extension is served from, next to the app (scripts/pack-extension.mjs). */
export const EXTENSION_ZIP = `${import.meta.env.BASE_URL}deep-work-blocker.zip`;

/**
 * "Block distracting sites": the list, and whether the extension that does
 * the blocking is in this browser, with how to add it when it is not.
 */
export function BlockerSettings() {
  const { t } = useT();
  const sites = useFocusPreferences().blockedSites;
  const presence = useBlockerPresence();
  const [draft, setDraft] = useState('');
  const save = (next: string[]) => setFocusPreferences({ blockedSites: next });
  const add = () => {
    const typed = parseSites(draft);
    if (typed.length > 0) save(mergeSites(sites, typed));
    setDraft('');
  };

  return <>
    <h3 className="setsubhead">{t('blocker.title')}</h3>
    <p className="setgroup-hint">{t('blocker.hint')}</p>

    <Row title={t('blocker.sites')} hint={t('blocker.sitesHint')} wide>
      <div className="mode-lanes-editor">
        {sites.length > 0 && <div className="mode-lanes-chips">
          {sites.map((site) => <span key={site} className="pill">
            <span>{site}</span>
            <button type="button" className="mode-lane-remove" aria-label={t('blocker.remove', { site })}
              onClick={() => save(sites.filter((other) => other !== site))}>×</button>
          </span>)}
        </div>}
        <input className="textfield mode-lanes-input" value={draft} aria-label={t('blocker.add')} placeholder={t('blocker.placeholder')}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={add}
          onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ',') { event.preventDefault(); add(); } }} />
        {sites.length === 0 && <div className="blk-suggest">
          <span>{t('blocker.suggest')}</span>
          {SUGGESTED_SITES.map((site) => <button key={site} type="button" className="chip" onClick={() => save(mergeSites(sites, [site]))}>+ {site}</button>)}
        </div>}
      </div>
    </Row>

    <Row title={t('blocker.extension')} hint={presence ? t('blocker.connected', { version: presence.version }) : t('blocker.missing')} wide>
      {presence
        ? <p className="blk-status is-on">{presence.blocking ? t('blocker.blockingNow') : t('blocker.ready')}</p>
        : <div className="blk-install">
          <a className="btn primary" href={EXTENSION_ZIP} download>{t('blocker.download')}</a>
          <ol>
            <li>{t('blocker.step1')}</li>
            <li>{t('blocker.step2')}</li>
            <li>{t('blocker.step3')}</li>
            <li>{t('blocker.step4')}</li>
          </ol>
          <p className="blk-note">{t('blocker.browsers')}</p>
        </div>}
    </Row>
  </>;
}
