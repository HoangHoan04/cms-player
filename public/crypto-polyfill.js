
(function () {
  var c = typeof globalThis !== "undefined" ? globalThis.crypto : undefined;
  if (!c) return;

  function fallbackUuid() {
    var uuid = "";
    for (var i = 0; i < 36; i++) {
      if (i === 8 || i === 13 || i === 18 || i === 23) {
        uuid += "-";
        continue;
      }
      if (i === 14) {
        uuid += "4";
        continue;
      }
      var r = (Math.random() * 16) | 0;
      uuid += (i === 19 ? (r & 3) | 8 : r).toString(16);
    }
    return uuid;
  }

  function uuidFromGetRandomValues() {
    var bytes = new Uint8Array(16);
    c.getRandomValues(bytes);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    var hex = "";
    for (var i = 0; i < bytes.length; i++) {
      hex += (bytes[i] + 0x100).toString(16).slice(1);
    }
    return (
      hex.slice(0, 8) +
      "-" +
      hex.slice(8, 12) +
      "-" +
      hex.slice(12, 16) +
      "-" +
      hex.slice(16, 20) +
      "-" +
      hex.slice(20)
    );
  }

  function polyfill() {
    if (typeof c.getRandomValues === "function") {
      try {
        return uuidFromGetRandomValues();
      } catch (e) {
        /* fall through */
      }
    }
    return fallbackUuid();
  }

  var ua = typeof navigator !== "undefined" ? navigator.userAgent || "" : "";
  var forceAndroid = /Android/i.test(ua);
  var missing = typeof c.randomUUID !== "function";
  if (!missing && !forceAndroid) return;

  try {
    Object.defineProperty(c, "randomUUID", {
      value: polyfill,
      configurable: true,
      writable: true,
    });
  } catch (e) {
    try {
      c.randomUUID = polyfill;
    } catch (e2) {
      /* ignore */
    }
  }
})();
