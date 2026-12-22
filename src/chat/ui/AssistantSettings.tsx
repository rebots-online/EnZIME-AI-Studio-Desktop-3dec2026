/** Where answers are written, what the customer has, and where to get more. Prices come from the store or its own page. */
import React, { useCallback, useEffect, useState } from 'react';
import { APP } from '../../config/app';
import { useEnzime } from '../../context/EnzimeContext';
import { useOnlineStatus } from '../../hooks/usePWAInstall';
import { platform, type AssistantOffer } from '../../platform';
import { refreshAccess, useConversation } from '../conversation';
import { forgetKey } from '../hosted';
import { LOCAL_MODELS, modelFor } from '../localModels';
import { PRIMARY, QUIET } from './parts';

/** A RevenueCat purchase link takes the customer's id as its last part. */
const linkFor = (link: string | null, appUserId: string): string | null =>
  link && `${link.replace(/\/$/, '')}/${encodeURIComponent(appUserId)}`;

const day = (iso: string): string =>
  new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

const AssistantSettings: React.FC = () => {
  const { preferences, updatePreferences, entitlement, showToast } = useEnzime();
  const { access } = useConversation();
  const online = useOnlineStatus();
  const [offers, setOffers] = useState<AssistantOffer[] | null>([]);
  const [buying, setBuying] = useState(false);
  const engine = preferences.assistantEngine;
  const { appUserId } = entitlement;

  const check = useCallback(() => void refreshAccess(appUserId), [appUserId]);

  useEffect(() => {
    check();
    // Back from the store's page: what was bought there shows at once.
    window.addEventListener('focus', check);
    return () => window.removeEventListener('focus', check);
  }, [check, online]);

  useEffect(() => {
    let gone = false;
    const ask = platform.assistantStore ? platform.assistantStore.offers(appUserId) : Promise.resolve(null);
    ask.catch(() => []).then((list) => !gone && setOffers(list));
    return () => {
      gone = true;
    };
  }, [appUserId, online]);

  const buy = async (offer: AssistantOffer) => {
    setBuying(true);
    const done = await platform.assistantStore!.buy(appUserId, offer);
    setBuying(false);
    if (!done.ok) {
      showToast(done.error);
      return;
    }
    await forgetKey();
    check();
    showToast(`${offer.title}: bought.`);
  };

  const openLink = async (url: string) => {
    await forgetKey();
    const opened = await platform.shell.openExternal?.(url);
    if (opened && !opened.ok) showToast(opened.error);
  };

  const shop = (kind: AssistantOffer['kind'], label: string, link: string | null) => {
    // Null means no store on this device sells for us, so the web page does.
    if (offers === null) {
      const url = linkFor(link, appUserId);
      return url ? (
        <button type="button" disabled={!online} onClick={() => void openLink(url)} className={PRIMARY}>{label}</button>
      ) : null;
    }
    return offers
      .filter((offer) => offer.kind === kind)
      .map((offer) => (
        <button key={offer.identifier} type="button" disabled={buying} onClick={() => void buy(offer)} className={QUIET}>
          {offer.title} · {offer.formattedPrice} {offer.periodLabel}
        </button>
      ));
  };

  const model = access && modelFor(access.onDevice);
  const bought = access?.onDevice.purchasedAtIso;

  const choice = (id: typeof engine, title: string, detail: React.ReactNode) => (
    <label
      className={`flex items-start gap-gutter-sm rounded-md border p-gutter-md cursor-pointer ${
        engine === id ? 'border-primary bg-surface-container' : 'border-outline-variant bg-surface-container-lowest'
      }`}
    >
      <input
        type="radio"
        name="assistant-engine"
        checked={engine === id}
        onChange={() => updatePreferences({ assistantEngine: id })}
        className="mt-1 w-5 h-5 shrink-0 accent-primary"
      />
      <span className="flex flex-col gap-1">
        <span className="font-label text-label-lg text-on-surface">{title}</span>
        <span className="text-body-sm text-on-surface-variant">{detail}</span>
      </span>
    </label>
  );

  return (
    <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md">
      <h2 className="font-title text-title-md text-on-surface">Assistant</h2>
      <div role="radiogroup" aria-label="Where answers are written" className="flex flex-col gap-gutter-sm">
        {choice(
          'hosted',
          'Online',
          <>
            Needs a connection. The question and the passages found for it go to the AI provider.{' '}
            {access?.hosted
              ? `You have US$${access.hosted.leftUsd.toFixed(2)} of credit left out of US$${access.hosted.creditUsd.toFixed(2)}.`
              : access
              ? 'Online answers are not switched on in this version.'
              : 'Your credit shows here once you are connected.'}
          </>
        )}
        {LOCAL_MODELS.length > 0 &&
          choice(
            'on_device',
            'On this device',
            <>
              Works with no signal, and nothing leaves the device.{' '}
              {model
                ? `Yours is ${model.name}${bought ? `, bought ${day(bought)}` : ''}. ${
                    access?.onDevice.updates ? 'New versions are included.' : 'It is yours to keep; new versions come with updates.'
                  } It downloads once, with your first question.`
                : 'Bought once and kept.'}
            </>
          )}
      </div>
      <div className="flex flex-wrap gap-gutter-xs empty:hidden">
        {shop('credit', 'Add online credit', APP.creditsLink)}
        {LOCAL_MODELS.length > 0 &&
          !(model && access?.onDevice.updates) &&
          shop('on_device', model ? 'Get updates for the on-device assistant' : 'Buy the on-device assistant', APP.localAiLink)}
      </div>
    </section>
  );
};

export default AssistantSettings;
