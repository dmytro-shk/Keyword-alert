// Send a message to content scripts when the history API changes (SPA navigation).
chrome.webNavigation.onHistoryStateUpdated.addListener(details => {
  if (details.tabId) {
    chrome.tabs.sendMessage(details.tabId, { type: 'url-changed' }, () => {
      // ignore sendMessage errors (tab might be unloading)
      const err = chrome.runtime.lastError;
      if (err) {
        // console.log('message error (normal in some cases):', err.message);
      }
    });
  }
});

// Read alerts aloud with chrome.tts. Unlike the page's speechSynthesis, this
// isn't blocked on pages the user hasn't clicked yet.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !chrome.tts) return;
  if (msg.type === 'ka-speak' && typeof msg.text === 'string' && msg.text) {
    chrome.tts.getVoices(voices => {
      const options = { enqueue: true };
      const rate = Number(msg.rate);
      options.rate = rate >= 0.5 && rate <= 2 ? rate : 1;
      if (msg.voice && voices.some(v => v.voiceName === msg.voice)) options.voiceName = msg.voice;
      chrome.tts.speak(msg.text, options, () => {
        const err = chrome.runtime.lastError;
        sendResponse({ ok: !err });
      });
    });
    return true; // respond asynchronously
  }
  if (msg.type === 'ka-stop') {
    chrome.tts.stop();
  }
});
