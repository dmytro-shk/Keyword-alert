// content.js — main/secondary trigger-based alert system
// COMBINATION-BASED LOGIC SYSTEM:
// Level 1: Keywords within each trigger set use defined AND/OR operators
// Level 2: Check ALL combinations of Main + Secondary trigger sets
// Final: (Main1 AND Secondary1) OR (Main1 AND Secondary2) OR (Main2 AND Secondary1) OR (Main2 AND Secondary2)...
const DEBUG = false;  // set true to see parsing logs in DevTools console
const DETAILED_DEBUG = false; // set true for very verbose logging

// Comprehensive debug logger
const DebugLogger = {
  session: Date.now(),

  log(category, message, data = null) {
    if (!DEBUG) return;
    const timestamp = new Date().toLocaleTimeString();
    const prefix = `🔍 [${category}] ${timestamp}:`;

    if (data) {
      console.log(prefix, message, data);
    } else {
      console.log(prefix, message);
    }
  },

  logSettings() {
    if (!DEBUG) return;
    chrome.storage.local.get(['alerts', 'mainTriggers', 'secondaryTriggers'], res => {
      console.log('\n════════════════════════════════════════');
      console.log('🔧 KEYWORD ALERT EXTENSION - DEBUG SETTINGS');
      console.log('════════════════════════════════════════');
      console.log(`🌐 URL: ${window.location.href}`);
      console.log(`⏰ Session: ${this.session}`);
      console.log(`📊 Storage Summary: ${(res.alerts || []).length} alerts, ${(res.mainTriggers || []).length} main triggers, ${(res.secondaryTriggers || []).length} secondary triggers`);

      console.log('\n📋 MAIN TRIGGERS:');
      (res.mainTriggers || []).forEach(trigger => {
        const keywordString = trigger.keywords.map((k, index) => {
          if (index === 0) return `"${k.keyword}"`;
          const prevOperator = trigger.keywords[index - 1].operator || 'AND';
          return `${prevOperator} "${k.keyword}"`;
        }).join(' ');
        console.log(`  • ${trigger.name} (ID: ${trigger.id}): ${keywordString}`);
      });

      console.log('\n📋 SECONDARY TRIGGERS:');
      (res.secondaryTriggers || []).forEach(trigger => {
        const keywordString = trigger.keywords.map((k, index) => {
          if (index === 0) return `"${k.keyword}"`;
          const prevOperator = trigger.keywords[index - 1].operator || 'AND';
          return `${prevOperator} "${k.keyword}"`;
        }).join(' ');
        console.log(`  • ${trigger.name} (ID: ${trigger.id}): ${keywordString}`);
      });

      console.log('\n🚨 ALERTS CONFIGURATION:');
      (res.alerts || []).forEach((alert, index) => {
        const mainTriggerNames = alert.mainTriggers.map(id => {
          const trigger = (res.mainTriggers || []).find(t => t.id === id);
          return trigger ? trigger.name : `MISSING(${id})`;
        });

        const secondaryTriggerNames = alert.secondaryTriggers.map(id => {
          const trigger = (res.secondaryTriggers || []).find(t => t.id === id);
          return trigger ? trigger.name : `MISSING(${id})`;
        });

        console.log(`  Alert ${index + 1}: "${alert.message}"`);
        console.log(`    Main: [${mainTriggerNames.join(', ')}]`);
        console.log(`    Secondary: [${secondaryTriggerNames.join(', ')}]`);
      });

      console.log('════════════════════════════════════════\n');
    });
  },

  logPageCheck(pageText) {
    if (!DEBUG) return;
    console.log('\n🔍 PAGE CHECK STARTED');
    console.log(`📄 Page text length: ${pageText.length} chars`);
    if (DETAILED_DEBUG) {
      console.log(`📄 First 200 chars: "${pageText.substring(0, 200)}..."`);
      if (pageText.length > 200) {
        console.log(`📄 Last 100 chars: "...${pageText.substring(pageText.length - 100)}"`);
      }
      console.log('\n📄 FULL PAGE TEXT (for debugging):');
      console.log('════════════════════════════════════════');
      console.log(pageText);
      console.log('════════════════════════════════════════\n');
    }
  },

  logAlertEvaluation(alertIndex, alert, result) {
    if (!DEBUG) return;
    const status = result.triggered ? '✅ TRIGGERED' : '❌ FAILED';
    console.log(`\n🚨 Alert ${alertIndex + 1}/? "${alert.message}" - ${status}`);

    if (result.matchingCombinations && result.matchingCombinations.length > 0) {
      console.log(`   ✅ Matching combinations:`);
      result.matchingCombinations.forEach((combo, index) => {
        console.log(`      ${index + 1}. ${combo}`);
      });
    } else {
      console.log(`   ❌ No combinations matched`);
    }

    if (result.alreadyShown) {
      console.log(`   ⏭️ Already shown in this session`);
    }
  },

  logTriggerEvaluation(triggerName, keywords, result, pageText) {
    if (!DETAILED_DEBUG) {
      console.log(`🎯 "${triggerName}": ${result ? '✅ MATCH' : '❌ NO MATCH'}`);
      return;
    }

    // Detailed mode - show keyword-by-keyword evaluation
    console.log(`\n🎯 EVALUATING: "${triggerName}"`);
    let currentResult = pageText.includes(keywords[0].keyword.toLowerCase());
    console.log(`   "${keywords[0].keyword}": ${currentResult ? '✅' : '❌'}`);

    for (let i = 1; i < keywords.length; i++) {
      const keywordMatch = pageText.includes(keywords[i].keyword.toLowerCase());
      const operator = keywords[i - 1].operator;
      const prevResult = currentResult;

      if (operator === 'AND') {
        currentResult = currentResult && keywordMatch;
      } else if (operator === 'OR') {
        currentResult = currentResult || keywordMatch;
      }

      console.log(`   ${operator} "${keywords[i].keyword}": ${keywordMatch ? '✅' : '❌'} → Result: ${currentResult ? '✅' : '❌'}`);
    }
  },

  logFinalResults(totalChecked, totalTriggered, triggeredAlerts) {
    if (!DEBUG) return;
    console.log('\n🏁 FINAL RESULTS');
    console.log(`📊 Alerts checked: ${totalChecked}`);
    console.log(`🎯 Alerts triggered: ${totalTriggered}`);

    if (totalTriggered > 0) {
      console.log('🚀 Showing alerts:');
      triggeredAlerts.forEach((alert, index) => {
        console.log(`   ${index + 1}. "${alert.message}"`);
      });
    } else {
      console.log('❌ No alerts to show');
    }
    console.log('════════════════════════════════════════\n');
  }
};


let alerted = false;
let checking = false;  // simple guard to avoid overlapping checks
let shownAlerts = new Set(); // Track which specific alerts have been shown
let lastCheckTime = 0; // Track last check time for debouncing
const CHECK_DEBOUNCE_MS = 1000; // Minimum time between checks
const suppressedAlerts = new Map(); // Track suppressed alerts: alertId -> expiryTime
const onScreen = new Set(); // Track message texts of modals currently visible on page

// Restore suppress state from storage so it survives page reloads
function loadSuppressState() {
  chrome.storage.local.get(['suppressedAlerts'], (result) => {
    const now = Date.now();
    const stored = result.suppressedAlerts || {};
    let hasStale = false;
    Object.entries(stored).forEach(([idStr, expiryTime]) => {
      if (expiryTime > now) {
        suppressedAlerts.set(parseInt(idStr), expiryTime);
      } else {
        hasStale = true;
      }
    });
    if (hasStale) {
      saveSuppressState(); // Clean up expired entries from storage
    }
  });
}

function saveSuppressState() {
  const state = {};
  suppressedAlerts.forEach((expiryTime, alertId) => {
    state[alertId] = expiryTime;
  });
  chrome.storage.local.set({ suppressedAlerts: state });
}

loadSuppressState();

// Normalize any historical alert format → [s1, s2, s3] strings
function resolveSectionContents(sections, fallbackMessage) {
  if (Array.isArray(sections) && sections.length > 0) {
    if (typeof sections[0] === 'string') {
      return [sections[0] || fallbackMessage || '', sections[1] || '', sections[2] || ''];
    }
    if (sections[0] !== null && typeof sections[0] === 'object') {
      return [sections[0]?.content || fallbackMessage || '', sections[1]?.content || '', sections[2]?.content || ''];
    }
  }
  return [fallbackMessage || '', '', ''];
}

function buildAlertTitle(debugInfo, showTriggerNames) {
  const base = '🚨 Keyword Alert';
  if (!debugInfo || !debugInfo.length || !showTriggerNames || showTriggerNames === 'none') return base;

  const mainNames = [...new Set(debugInfo.map(c => c.mainTrigger).filter(Boolean))];
  const secNames  = [...new Set(debugInfo.map(c => c.secondaryTrigger).filter(Boolean))];

  let forPart = '';
  if (showTriggerNames === 'main' && mainNames.length) {
    forPart = mainNames.join(', ');
  } else if (showTriggerNames === 'secondary' && secNames.length) {
    forPart = secNames.join(', ');
  } else if (showTriggerNames === 'both') {
    const parts = [];
    if (mainNames.length) parts.push(mainNames.join(', '));
    if (secNames.length)  parts.push(secNames.join(', '));
    forPart = parts.join(' + ');
  }

  return forPart ? `${base} for: ${forPart}` : base;
}

// ===== POPUP THEMES =====
// 'classic' holds exactly the values the popup has always used, so users who
// never touch the "Popup Style" setting see no visual change.
const POPUP_THEMES = {
  classic: {
    overlayBg: 'rgba(0, 0, 0, 0.7)',
    overlayExtra: '',
    overlayAnimation: '',
    modalBg: 'white',
    modalPadding: '24px',
    modalRadius: '12px',
    modalMaxWidth: '500px',
    modalShadow: '0 10px 40px rgba(0, 0, 0, 0.3)',
    modalBorder: 'none',
    modalAnimation: 'slideIn 0.3s ease-out',
    titleColor: '#1a1a1a',
    titleSize: '18px',
    sectionBorder: '1px solid #e0e0e0',
    sectionRadius: '8px',
    sectionBg: '#f8f9fa',
    sectionNameColor: '#666',
    sectionContentColor: '#333',
    copyBg: '#f0f0f0', copyHover: '#e0e0e0', copyColor: '#000',
    copyBorder: '#ccc', copyRadius: '4px',
    copiedBg: '#d4edda', copiedBorder: '#b8dfc4',
    btnRadius: '6px',
    okBg: '#007bff', okHover: '#0056b3',
    copyAllBg: '#28a745', copyAllHover: '#1e7e34',
    suppressBg: '#6c757d', suppressHover: '#5a6268',
    debugBorder: '#e0d7f0', debugBg: '#f8f0ff', debugColor: '#666'
  },
  modern: {
    overlayBg: 'rgba(15, 23, 42, 0.45)',
    overlayExtra: 'backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px);',
    overlayAnimation: 'kaFadeIn 0.25s ease-out',
    modalBg: '#ffffff',
    modalPadding: '28px',
    modalRadius: '20px',
    modalMaxWidth: '520px',
    modalShadow: '0 24px 60px rgba(15, 23, 42, 0.18), 0 2px 8px rgba(15, 23, 42, 0.06)',
    modalBorder: '1px solid rgba(15, 23, 42, 0.06)',
    modalAnimation: 'kaPopIn 0.3s cubic-bezier(0.2, 0.8, 0.2, 1)',
    titleColor: '#0f172a',
    titleSize: '19px',
    sectionBorder: '1px solid #e2e8f0',
    sectionRadius: '14px',
    sectionBg: '#f8fafc',
    sectionNameColor: '#64748b',
    sectionContentColor: '#1e293b',
    copyBg: '#ffffff', copyHover: '#eef2ff', copyColor: '#4338ca',
    copyBorder: '#c7d2fe', copyRadius: '999px',
    copiedBg: '#dcfce7', copiedBorder: '#86efac',
    btnRadius: '12px',
    okBg: '#4f46e5', okHover: '#4338ca',
    copyAllBg: '#10b981', copyAllHover: '#059669',
    suppressBg: '#94a3b8', suppressHover: '#64748b',
    debugBorder: '#e9d5ff', debugBg: '#faf5ff', debugColor: '#64748b'
  }
};

function getPopupTheme(name) {
  return POPUP_THEMES[name] || POPUP_THEMES.classic;
}

// ===== READ ALERTS ALOUD (opt-in) =====
// Speech goes through the extension's background worker (chrome.tts), which
// works even on pages the user hasn't clicked yet. If that isn't available
// (e.g. the extension was just updated and this page still runs the old
// context), fall back to the page's speechSynthesis. Chrome blocks that on
// pages the user hasn't clicked or typed in yet, so blocked readings wait
// here and are spoken on the next click or key press.
let blockedSpeech = [];
let speechHint = null; // small corner hint shown while voice-only alerts wait to be heard

function getVoicesReady(timeoutMs = 1000) {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    const voices = synth.getVoices();
    if (voices.length) return resolve(voices);
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      synth.removeEventListener('voiceschanged', finish);
      resolve(synth.getVoices());
    };
    synth.addEventListener('voiceschanged', finish);
    setTimeout(finish, timeoutMs);
  });
}

// Text to read: every non-empty section, prefixed with its section name when one is set.
function buildSpeechText(sections, message, sectionNames) {
  const contents = resolveSectionContents(sections, message);
  const names = sectionNames || [];
  return contents
    .map((content, i) => {
      if (!content) return '';
      const name = (names[i] || '').trim();
      return name ? `${name}. ${content}` : content;
    })
    .filter(Boolean)
    .join('.\n');
}

function showSpeechHint() {
  const count = blockedSpeech.filter(item => item.showHint).length;
  if (!count) return;
  const label = `🔊 ${count} keyword alert${count > 1 ? 's' : ''} waiting. Click anywhere on the page to hear ${count > 1 ? 'them' : 'it'}.`;
  if (speechHint) {
    speechHint.textContent = label;
    return;
  }
  speechHint = document.createElement('div');
  speechHint.textContent = label;
  speechHint.style.cssText = `
    position: fixed;
    right: 16px;
    bottom: 16px;
    max-width: 320px;
    padding: 10px 14px;
    background: #1f2937;
    color: #fff;
    border-radius: 10px;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.25);
    font: 13px/1.4 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    z-index: 999999;
    cursor: pointer;
  `;
  (document.body || document.documentElement).appendChild(speechHint);
}

function removeSpeechHint() {
  if (speechHint && speechHint.parentNode) speechHint.parentNode.removeChild(speechHint);
  speechHint = null;
}

function disarmBlockedSpeech() {
  document.removeEventListener('pointerdown', playBlockedSpeech, true);
  document.removeEventListener('keydown', playBlockedSpeech, true);
}

function playBlockedSpeech() {
  disarmBlockedSpeech();
  removeSpeechHint();
  const queue = blockedSpeech;
  blockedSpeech = [];
  queue.forEach(item => speakInPage(item.text, item.settings, { isRetry: true }));
}

function speakAlert(text, settings, options = {}) {
  if (!text) return;
  try {
    chrome.runtime.sendMessage({ type: 'ka-speak', text, voice: settings.ttsVoice || '', rate: settings.ttsRate || 1 }, (resp) => {
      if (chrome.runtime.lastError || !resp || !resp.ok) speakInPage(text, settings, options);
    });
  } catch (_) {
    speakInPage(text, settings, options);
  }
}

async function speakInPage(text, settings, options = {}) {
  if (!text || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') return;
  try {
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(text);
    const rate = Number(settings.ttsRate);
    utterance.rate = rate >= 0.5 && rate <= 2 ? rate : 1;
    if (settings.ttsVoice) {
      const voices = await getVoicesReady();
      const voice = voices.find(v => v.voiceURI === settings.ttsVoice) || voices.find(v => v.name === settings.ttsVoice);
      if (voice) utterance.voice = voice;
    }
    utterance.onerror = (e) => {
      if (e.error !== 'not-allowed' || options.isRetry) return;
      blockedSpeech.push({ text, settings, showHint: !!options.showHint });
      document.addEventListener('pointerdown', playBlockedSpeech, true);
      document.addEventListener('keydown', playBlockedSpeech, true);
      showSpeechHint();
    };
    synth.speak(utterance); // queued after anything already being read
  } catch (err) {
    console.log('Keyword Alert: could not read alert aloud', err);
  }
}

// Stop reading (used when a popup is dismissed). Voice-only readings that are
// still waiting for a click are kept so they aren't lost.
function stopSpeaking() {
  blockedSpeech = blockedSpeech.filter(item => item.showHint);
  if (!blockedSpeech.length) {
    disarmBlockedSpeech();
    removeSpeechHint();
  }
  try {
    chrome.runtime.sendMessage({ type: 'ka-stop' }, () => void chrome.runtime.lastError);
  } catch (_) { /* ignore */ }
  try {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  } catch (_) { /* ignore */ }
}

// Function to show custom alert dialog
function showCustomAlert(message, alertId, debugInfo, sections) {
  return new Promise((resolve) => {
    chrome.storage.local.get(['alertStyle', 'sectionNames', 'debugMode', 'showTriggerNames', 'popupTheme', 'ttsEnabled', 'ttsVoice', 'ttsRate'], (result) => {
      const alertStyle = result.alertStyle || 'custom';
      const sectionNames = result.sectionNames || [];
      const debugMode = result.debugMode || false;
      const showTriggerNames = result.showTriggerNames || 'none';
      const theme = getPopupTheme(result.popupTheme);
      const ttsEnabled = result.ttsEnabled === true; // off unless explicitly turned on
      const ttsSettings = { ttsVoice: result.ttsVoice || '', ttsRate: result.ttsRate || 1 };
      const speechText = buildSpeechText(sections, message, sectionNames);

      if (alertStyle === 'voice') {
        // Voice only: no popup, the alert is read aloud in the background.
        speakAlert(`Keyword alert. ${speechText}`, ttsSettings, { showHint: true });
        resolve(null);
      } else if (alertStyle === 'native') {
        if (ttsEnabled) speakAlert(speechText, ttsSettings);
        window.alert(message);
        resolve(null);
      } else {
        if (onScreen.has(message)) {
          resolve(null); // same alert already visible — drop this one
          return;
        }
        onScreen.add(message);
        const modal = createAlertModal(message, alertId, debugInfo, resolve, sections, sectionNames, debugMode, showTriggerNames, theme, ttsEnabled);
        document.body.appendChild(modal);
        if (ttsEnabled) speakAlert(speechText, ttsSettings);
      }
    });
  });
}

// Function to create custom alert modal
function createAlertModal(message, alertId, debugInfo, resolve, sections, sectionNames, debugMode, showTriggerNames, theme, ttsEnabled) {
  const T = theme || POPUP_THEMES.classic;
  const overlay = document.createElement('div');
  overlay.style.cssText = `
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: ${T.overlayBg};
    z-index: 999999;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    ${T.overlayExtra}
    ${T.overlayAnimation ? `animation: ${T.overlayAnimation};` : ''}
  `;

  const modal = document.createElement('div');
  modal.style.cssText = `
    background: ${T.modalBg};
    padding: ${T.modalPadding};
    border-radius: ${T.modalRadius};
    max-width: ${T.modalMaxWidth};
    width: 90%;
    box-shadow: ${T.modalShadow};
    animation: ${T.modalAnimation};
    ${T.modalBorder !== 'none' ? `border: ${T.modalBorder};` : ''}
  `;

  const style = document.createElement('style');
  style.textContent = `
    @keyframes slideIn {
      from { transform: translateY(-20px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }
    @keyframes kaFadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes kaPopIn {
      from { transform: translateY(8px) scale(0.98); opacity: 0; }
      to { transform: translateY(0) scale(1); opacity: 1; }
    }
  `;
  document.head.appendChild(style);

  const title = document.createElement('div');
  title.style.cssText = `
    font-size: ${T.titleSize};
    font-weight: 600;
    margin-bottom: 12px;
    color: ${T.titleColor};
  `;
  title.textContent = buildAlertTitle(debugInfo, showTriggerNames);

  // Resolve sections from any historical format
  const contents = resolveSectionContents(sections, message);
  const names = sectionNames || [];

  // Build section cards and collect lines for Copy All
  const sectionsWrap = document.createElement('div');
  sectionsWrap.style.cssText = 'margin-bottom: 12px;';
  const copyAllLines = [];

  contents.forEach((content, i) => {
    if (!content) return;
    const name = names[i] || `Section ${i + 1}`;
    copyAllLines.push(`${name}:\n${content}`);

    const sectionDiv = document.createElement('div');
    sectionDiv.style.cssText = `
      border: ${T.sectionBorder};
      border-radius: ${T.sectionRadius};
      padding: 10px 12px;
      margin-bottom: 8px;
      background: ${T.sectionBg};
    `;

    const nameEl = document.createElement('div');
    nameEl.style.cssText = `
      font-size: 11px;
      font-weight: 600;
      color: ${T.sectionNameColor};
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 6px;
    `;
    nameEl.textContent = name;
    sectionDiv.appendChild(nameEl);

    const row = document.createElement('div');
    row.style.cssText = 'display: flex; gap: 8px; align-items: flex-start;';

    const contentEl = document.createElement('div');
    contentEl.style.cssText = `
      flex: 1;
      font-size: 13px;
      color: ${T.sectionContentColor};
      line-height: 1.5;
      white-space: pre-wrap;
      word-break: break-word;
    `;
    contentEl.textContent = content;
    row.appendChild(contentEl);

    const copyBtn = document.createElement('button');
    copyBtn.textContent = '📋 Copy';
    copyBtn.style.cssText = `
      padding: 4px 10px;
      background: ${T.copyBg};
      color: ${T.copyColor};
      border: 1px solid ${T.copyBorder};
      border-radius: ${T.copyRadius};
      font-size: 12px;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;
    `;
    copyBtn.onmouseover = () => copyBtn.style.background = T.copyHover;
    copyBtn.onmouseout = () => copyBtn.style.background = T.copyBg;
    copyBtn.onclick = () => {
      navigator.clipboard.writeText(content).then(() => {
        copyBtn.textContent = '✓ Copied!';
        copyBtn.style.background = T.copiedBg;
        copyBtn.style.borderColor = T.copiedBorder;
        setTimeout(() => {
          copyBtn.textContent = '📋 Copy';
          copyBtn.style.background = T.copyBg;
          copyBtn.style.borderColor = T.copyBorder;
        }, 1500);
      });
    };
    row.appendChild(copyBtn);

    sectionDiv.appendChild(row);
    sectionsWrap.appendChild(sectionDiv);
  });

  // Debug info (collapsible) — only shown when debug mode is on
  if (debugMode && debugInfo && debugInfo.length > 0) {
    const debugDetails = document.createElement('details');
    debugDetails.style.cssText = `
      font-size: 11px; color: ${T.debugColor};
      border: 1px solid ${T.debugBorder};
      border-radius: 6px;
      padding: 6px 8px;
      background: ${T.debugBg};
      margin-bottom: 12px;
    `;
    const summary = document.createElement('summary');
    summary.style.cursor = 'pointer';
    summary.textContent = '🐛 Debug Info';
    const debugContent = document.createElement('div');
    debugContent.style.cssText = 'margin-top: 6px; line-height: 1.6;';
    debugContent.textContent = '• ' + debugInfo.map(combo => combo.secondaryTrigger
      ? `Main: "${combo.mainTrigger}" (${combo.mainKeywords.join(', ')}) + Secondary: "${combo.secondaryTrigger}" (${combo.secondaryKeywords.join(', ')})`
      : `Main: "${combo.mainTrigger}" (${combo.mainKeywords.join(', ')})`
    ).join('\n• ');
    debugDetails.appendChild(summary);
    debugDetails.appendChild(debugContent);
    sectionsWrap.appendChild(debugDetails);
  }

  const buttonContainer = document.createElement('div');
  buttonContainer.style.cssText = `display: flex; gap: 8px; flex-wrap: wrap;`;

  const closeBtn = document.createElement('button');
  closeBtn.textContent = 'OK';
  closeBtn.style.cssText = `
    flex: 1;
    padding: 10px 16px;
    background: ${T.okBg};
    color: white;
    border: none;
    border-radius: ${T.btnRadius};
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
  `;
  closeBtn.onmouseover = () => closeBtn.style.background = T.okHover;
  closeBtn.onmouseout = () => closeBtn.style.background = T.okBg;

  const dismissModal = () => {
    document.removeEventListener('keydown', onKeyDown);
    onScreen.delete(message);
    if (ttsEnabled) stopSpeaking();
    document.body.removeChild(overlay);
    resolve(null);
  };

  const onKeyDown = (e) => {
    if (e.key === 'Escape') dismissModal();
  };
  document.addEventListener('keydown', onKeyDown);

  closeBtn.onclick = dismissModal;

  const suppress1 = createSuppressButton('1 min', 1, alertId, overlay, resolve, () => {
    document.removeEventListener('keydown', onKeyDown);
    onScreen.delete(message);
    if (ttsEnabled) stopSpeaking();
  }, T);

  // Button order: Suppress → Copy All → OK
  buttonContainer.appendChild(suppress1);

  if (copyAllLines.length >= 2) {
    const copyAllBtn = document.createElement('button');
    copyAllBtn.textContent = '📋 Copy All';
    copyAllBtn.style.cssText = `
      padding: 10px 16px;
      background: ${T.copyAllBg};
      color: white;
      border: none;
      border-radius: ${T.btnRadius};
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
    `;
    copyAllBtn.onmouseover = () => copyAllBtn.style.background = T.copyAllHover;
    copyAllBtn.onmouseout = () => copyAllBtn.style.background = T.copyAllBg;
    copyAllBtn.onclick = () => {
      navigator.clipboard.writeText(copyAllLines.join('\n\n')).then(() => {
        copyAllBtn.textContent = '✓ All Copied!';
        copyAllBtn.style.background = T.copyAllHover;
        setTimeout(() => {
          copyAllBtn.textContent = '📋 Copy All';
          copyAllBtn.style.background = T.copyAllBg;
        }, 1500);
      });
    };
    buttonContainer.appendChild(copyAllBtn);
  }

  buttonContainer.appendChild(closeBtn);

  modal.appendChild(title);
  modal.appendChild(sectionsWrap);
  modal.appendChild(buttonContainer);
  overlay.appendChild(modal);

  return overlay;
}

function createSuppressButton(label, minutes, alertId, overlay, resolve, onCleanup, theme) {
  const T = theme || POPUP_THEMES.classic;
  const btn = document.createElement('button');
  btn.textContent = `Suppress for ${label}`;
  btn.style.cssText = `
    padding: 10px 16px;
    background: ${T.suppressBg};
    color: white;
    border: none;
    border-radius: ${T.btnRadius};
    font-size: 14px;
    font-weight: 500;
    cursor: pointer;
    transition: background 0.2s;
  `;
  btn.onmouseover = () => btn.style.background = T.suppressHover;
  btn.onmouseout = () => btn.style.background = T.suppressBg;
  btn.onclick = () => {
    const expiryTime = Date.now() + (minutes * 60 * 1000);
    suppressedAlerts.set(alertId, expiryTime);
    saveSuppressState();
    shownAlerts.delete(alertId);
    console.log(`Alert ${alertId} suppressed for ${minutes} minute(s)`);
    if (onCleanup) onCleanup();
    document.body.removeChild(overlay);
    resolve({ suppressed: true, minutes });
  };
  return btn;
}

function safeGetPageText() {
  // prefer innerText (visible text), fallback to textContent
  const raw = (document.body && (document.body.innerText || document.body.textContent)) || '';
  // normalize line endings and unicode normalization for more robust matching
  return raw.normalize ? raw.normalize('NFC') : raw;
}

// Function to evaluate trigger with AND/OR logic
window.evaluateTrigger = function evaluateTrigger(trigger, text) {
  const keywords = trigger.keywords;
  if (keywords.length === 0) return false;

  let result = text.includes(keywords[0].keyword.toLowerCase());

  for (let i = 1; i < keywords.length; i++) {
    const prevOperator = keywords[i - 1].operator;
    const keywordMatch = text.includes(keywords[i].keyword.toLowerCase());

    if (prevOperator === 'AND') {
      result = result && keywordMatch;
    } else if (prevOperator === 'OR') {
      result = result || keywordMatch;
    }
  }

  // Use the new debug logger
  DebugLogger.logTriggerEvaluation(trigger.name, keywords, result, text);

  return result;
}

// Enhanced function to evaluate trigger and return detailed match information
window.evaluateTriggerWithDetails = function evaluateTriggerWithDetails(trigger, text) {
  const keywords = trigger.keywords;
  if (keywords.length === 0) return { matched: false, matchedKeywords: [], expression: '' };

  const matchedKeywords = [];
  const expressionParts = [];

  // Check first keyword
  const firstMatch = text.includes(keywords[0].keyword.toLowerCase());
  if (firstMatch) {
    matchedKeywords.push(keywords[0].keyword);
  }
  expressionParts.push(`"${keywords[0].keyword}":${firstMatch ? 'TRUE' : 'FALSE'}`);

  let result = firstMatch;

  // Check remaining keywords with operators
  for (let i = 1; i < keywords.length; i++) {
    const prevOperator = keywords[i - 1].operator;
    const keywordMatch = text.includes(keywords[i].keyword.toLowerCase());

    if (keywordMatch) {
      matchedKeywords.push(keywords[i].keyword);
    }

    expressionParts.push(`${prevOperator} "${keywords[i].keyword}":${keywordMatch ? 'TRUE' : 'FALSE'}`);

    if (prevOperator === 'AND') {
      result = result && keywordMatch;
    } else if (prevOperator === 'OR') {
      result = result || keywordMatch;
    }
  }

  return {
    matched: result,
    matchedKeywords: matchedKeywords,
    expression: expressionParts.join(' '),
    triggerName: trigger.name
  };
}

function checkPage() {
  const now = Date.now();

  if (checking) {
    DebugLogger.log('SYSTEM', 'Already checking page, skipping duplicate call');
    return;
  }

  // Debounce rapid checks (except for manual tests)
  if (!window.manualTest && now - lastCheckTime < CHECK_DEBOUNCE_MS) {
    DebugLogger.log('SYSTEM', `Debounced check - too soon (${now - lastCheckTime}ms since last)`);
    return;
  }

  checking = true;
  lastCheckTime = now;
  DebugLogger.log('SYSTEM', 'Page check initiated');

  chrome.storage.local.get(['alerts', 'mainTriggers', 'secondaryTriggers'], res => {
    try {
      const pageText = (safeGetPageText() || '').toLowerCase();
      const alerts = res.alerts || [];
      const mainTriggers = res.mainTriggers || [];
      const secondaryTriggers = res.secondaryTriggers || [];

      // Show settings on first run or when explicitly requested
      if (!window.settingsLogged) {
        DebugLogger.logSettings();
        window.settingsLogged = true;
      }

      DebugLogger.logPageCheck(pageText);

      if (alerts.length === 0) {
        DebugLogger.log('SYSTEM', 'No alerts configured');
        return;
      }

      let alertsTriggered = 0;
      const triggeredAlerts = [];

      alerts.forEach((alertItem, alertIndex) => {
        // Check if alert is currently suppressed
        const suppressExpiry = suppressedAlerts.get(alertItem.id);
        if (suppressExpiry && Date.now() < suppressExpiry) {
          DebugLogger.log('SYSTEM', `Alert "${alertItem.message}" is suppressed until ${new Date(suppressExpiry).toLocaleTimeString()}`);
          return; // Skip this alert
        } else if (suppressExpiry) {
          // Suppression expired, remove it
          suppressedAlerts.delete(alertItem.id);
          saveSuppressState();
        }

        // Check all combinations of main + secondary trigger sets
        let triggered = false;
        let matchingCombinations = [];

        // If no secondary triggers are specified, only check main triggers
        if (!alertItem.secondaryTriggers || alertItem.secondaryTriggers.length === 0) {
          // Check if any main trigger matches when no secondary triggers required
          for (const mainTriggerId of alertItem.mainTriggers) {
            const trigger = mainTriggers.find(t => t.id === mainTriggerId);
            if (!trigger) {
              DebugLogger.log('ERROR', `Main trigger ID ${mainTriggerId} not found for alert "${alertItem.message}"`);
              continue;
            }

            const mainDetails = window.evaluateTriggerWithDetails(trigger, pageText);
            if (mainDetails.matched) {
              triggered = true;

              // Create detailed debug information for main-only alerts
              const detailedInfo = {
                mainTrigger: mainDetails.triggerName,
                mainKeywords: mainDetails.matchedKeywords,
                mainExpression: mainDetails.expression,
                secondaryTrigger: null,
                secondaryKeywords: [],
                secondaryExpression: null
              };

              matchingCombinations.push(detailedInfo);
            }
          }
        } else {
          // Performance optimization: Check main triggers first, then only check secondary if main matches
          for (const mainTriggerId of alertItem.mainTriggers) {
            const mainTrigger = mainTriggers.find(t => t.id === mainTriggerId);
            if (!mainTrigger) {
              DebugLogger.log('ERROR', `Main trigger ID ${mainTriggerId} not found for alert "${alertItem.message}"`);
              continue;
            }

            const mainDetails = window.evaluateTriggerWithDetails(mainTrigger, pageText);

            // Only check secondary triggers if main trigger matched (performance optimization)
            if (mainDetails.matched) {
              for (const secondaryTriggerId of alertItem.secondaryTriggers) {
                const secondaryTrigger = secondaryTriggers.find(t => t.id === secondaryTriggerId);
                if (!secondaryTrigger) {
                  DebugLogger.log('ERROR', `Secondary trigger ID ${secondaryTriggerId} not found for alert "${alertItem.message}"`);
                  continue;
                }

                const secondaryDetails = window.evaluateTriggerWithDetails(secondaryTrigger, pageText);

                // If both main and secondary trigger in this combination match
                if (secondaryDetails.matched) {
                  triggered = true;

                  // Create detailed debug information
                  const detailedInfo = {
                    mainTrigger: mainDetails.triggerName,
                    mainKeywords: mainDetails.matchedKeywords,
                    mainExpression: mainDetails.expression,
                    secondaryTrigger: secondaryDetails.triggerName,
                    secondaryKeywords: secondaryDetails.matchedKeywords,
                    secondaryExpression: secondaryDetails.expression
                  };

                  matchingCombinations.push(detailedInfo);
                }
              }
            }
          }
        }

        // For debugging: show which combinations matched
        if (matchingCombinations.length > 0) {
          DebugLogger.log('COMBINATIONS', `Matching combinations for "${alertItem.message}":`, matchingCombinations);
        }
        const alreadyShown = shownAlerts.has(alertItem.id);

        DebugLogger.logAlertEvaluation(alertIndex, alertItem, {
          triggered,
          matchingCombinations,
          alreadyShown
        });

        if (triggered && !alreadyShown) {
          triggeredAlerts.push({
            message: alertItem.message,
            id: alertItem.id,
            index: alertsTriggered + 1,
            debugInfo: matchingCombinations,
            sections: alertItem.sections || []
          });
          shownAlerts.add(alertItem.id);
          alertsTriggered++;
        }
      });

      // Show final results and display alerts
      DebugLogger.logFinalResults(alerts.length, alertsTriggered, triggeredAlerts);

      if (alertsTriggered > 0) {
        // Show alerts sequentially, deduplicating by section-1 content
        const shownMessages = new Set();
        let delay = 0;
        triggeredAlerts.forEach(alertObj => {
          const primaryText = resolveSectionContents(alertObj.sections, alertObj.message)[0] || alertObj.message;
          if (shownMessages.has(primaryText)) return;
          shownMessages.add(primaryText);

          setTimeout(async () => {
            DebugLogger.log('ALERT', `Displaying: "${primaryText}"`);
            // showCustomAlert reads debugMode/sectionNames from storage internally
            await showCustomAlert(primaryText, alertObj.id, alertObj.debugInfo, alertObj.sections);
          }, delay);
          delay += 300;
        });
        alerted = true;
      }
    } finally {
      checking = false;
    }
  });
}

// initial run on load (works when content script is injected on page load)
if (document.readyState === 'complete' || document.readyState === 'interactive') {
  setTimeout(checkPage, 50); // small delay lets late-rendered text settle
} else {
  window.addEventListener('DOMContentLoaded', () => setTimeout(checkPage, 50));
}

// handle SPA soft navigations and manual retrigger from popup
chrome.runtime.onMessage.addListener(msg => {
  if (msg && msg.type === 'url-changed') {
    alerted = false;
    shownAlerts.clear();
    console.log('🔄 URL changed - reset alert tracking');
    setTimeout(checkPage, 150);
  }
  if (msg && msg.type === 'retrigger') {
    alerted = false;
    shownAlerts.clear();
    suppressedAlerts.clear();
    saveSuppressState(); // wipe persisted suppress so storage matches
    window.settingsLogged = false;
    console.log('🔄 Manual retrigger from popup — suppress cleared');
    checkPage();
  }
});

// observe DOM changes with debouncing to prevent duplicate alerts
let observerTimeout;
const observer = new MutationObserver(() => {
  // Clear existing timeout to debounce rapid changes
  clearTimeout(observerTimeout);
  observerTimeout = setTimeout(() => {
    DebugLogger.log('OBSERVER', 'DOM change detected, checking page');
    checkPage();
  }, 500); // 500ms debounce for DOM changes
});
observer.observe(document.body || document.documentElement, { childList: true, subtree: true });