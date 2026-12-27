import { browser } from 'wxt/browser';
import { defineContentScript } from 'wxt/utils/define-content-script';
import type { EdSignIn } from '../core/commands';
import { ED_ORIGIN, ED_SIGN_IN } from '../university/monash';

/** Ed's page writes the sign-in at a moment of its own, and renews it. */
const LOOK_AGAIN = 2000;

/**
 * The only part of Unidock that runs in a web page. It copies the sign-in that
 * Ed's page keeps in this browser, and reads, shows and changes nothing else
 * (D-06). It cannot read what Unidock saved.
 */
export default defineContentScript({
  matches: [`${ED_ORIGIN}/*`],
  main() {
    let told: string | null | undefined;
    const look = () => {
      const token = localStorage.getItem(ED_SIGN_IN);
      if (token === told) return;
      told = token;
      const message: EdSignIn = { type: 'edSignIn', token };
      // Fails when Unidock was updated meanwhile. Then the next page does it.
      Promise.resolve()
        .then(() => browser.runtime.sendMessage(message))
        .catch(() => clearInterval(again));
    };
    const again = setInterval(look, LOOK_AGAIN);
    look();
  },
});
