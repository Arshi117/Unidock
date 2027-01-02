import { defineConfig } from 'wxt';
import { ED_FILES } from './src/core/announcements';
import {
  ECHO_ORIGIN,
  ECHO_PICTURES,
  ED_ORIGIN,
  MOODLE_FILE_STORE,
  MOODLE_FILES,
  MOODLE_ORIGIN,
  PANOPTO_ORIGIN,
  PANOPTO_PICTURE_STORE,
  PANOPTO_PICTURES,
  YOUTUBE_ORIGIN,
  YOUTUBE_PICTURES,
} from './src/university/monash';

// The public half of Unidock's own key. It fixes the extension's ID, and with
// it the saved data, across updates (D-02). Never change it. The private half
// is not in this repository.
const PUBLIC_KEY =
  'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAt/rnqSMBINan2xK+pp+e9FlWR/eM4xxA2cTVIuQyH7bnXmFw98SSA2WFo4eb+8PhnMjRAdVkt6n1Qcre3QKN7coIt8sqyGX1SgKzhMYY7CDsY1HM1g4YLNNyLnNoNMV8Iv27mp4+GLzm+osG16GEfiocc1KrU4+wjdoBUq0gO2yjsYsrOT/naJb9NqVeqgznn1tVrIF8yFEJ6Nnk0P1Pzb/9uqxvbNDy9mW2Sm0W52vVWB5Cm8aG9GJG6AJ8CjoxiWJkXcpwsAcLN+EslLUD+5Xms5CuJlf/n2LUTSD8NAWkNCaUE1xUBXdW9SLb5KyHuJRE8QqBxtkmuZ8o+PvJaQIDAQAB';

const ICON_SIZES = [16, 32, 48, 128];
/** What YouTube and Panopto need before they play inside Unidock (D-13). */
const HEADER_RULES = 'header-rules.json';

export default defineConfig({
  srcDir: 'src',
  // Not hidden, so the folder can be picked in the browser's "Load unpacked".
  outDir: 'output',
  modules: ['@wxt-dev/module-react'],
  // Every name is imported from where it lives, so the folder rule (D-17) can
  // be read off the import lines.
  imports: false,
  hooks: {
    // The icon has one home, assets/icon, which the README shows too.
    'build:publicAssets': (wxt, files) => {
      for (const size of ICON_SIZES) {
        files.push({
          absoluteSrc: `${wxt.config.root}/assets/icon/icon-${size}.png`,
          relativeDest: `icon/${size}.png`,
        });
      }
      files.push({
        absoluteSrc: `${wxt.config.root}/${HEADER_RULES}`,
        relativeDest: HEADER_RULES,
      });
    },
  },
  manifest: {
    name: 'Unidock',
    description:
      'Your deadlines and your teachers’ announcements in one place, on this computer only.',
    key: PUBLIC_KEY,
    // Lowest version with the browser's own Temporal (D-11).
    minimum_chrome_version: '144',
    // Must equal permissions.json; scripts/check_permissions.py compares them.
    permissions: [
      'unlimitedStorage',
      'alarms',
      'storage',
      'declarativeNetRequestWithHostAccess',
    ],
    host_permissions: [
      `${MOODLE_ORIGIN}/*`,
      `${ED_ORIGIN}/*`,
      `${MOODLE_FILE_STORE}/*`,
      `${ED_FILES}/*`,
      `${ECHO_ORIGIN}/*`,
      `${PANOPTO_ORIGIN}/*`,
      `${YOUTUBE_ORIGIN}/*`,
    ],
    declarative_net_request: {
      rule_resources: [{ id: 'players', enabled: true, path: HEADER_RULES }],
    },
    icons: Object.fromEntries(
      ICON_SIZES.map((size) => [size, `icon/${size}.png`]),
    ),
    action: { default_title: 'Unidock' },
    content_security_policy: {
      // Nothing from outside the package but pictures, from where Moodle and
      // Ed keep files and the three sites the pictures of videos (D-23). A frame shows a PDF that the gate fetched, which the
      // page itself holds (D-22), or the player of a listed site (D-13).
      extension_pages:
        // This holds for the background program too, whose gate reads them. It
        // also stops a request that a site sends on to any other address.
        // That no page makes requests is held by scripts/check_layers.py.
        `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' ${MOODLE_FILES} ${MOODLE_FILE_STORE} ${ED_FILES} ${YOUTUBE_PICTURES} ${PANOPTO_PICTURES} ${PANOPTO_PICTURE_STORE} ${ECHO_PICTURES}; font-src 'self'; connect-src ${MOODLE_ORIGIN} ${ED_ORIGIN} ${MOODLE_FILE_STORE} ${ED_FILES} ${ECHO_ORIGIN}; frame-src blob: ${ECHO_ORIGIN} ${PANOPTO_ORIGIN} ${YOUTUBE_ORIGIN}; base-uri 'none'; form-action 'none'`,
    },
  },
});
