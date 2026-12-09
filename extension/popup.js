// EcoTracker v1 — extension/popup.js (PROTOTYPE)
// Opens the live site. If the input is a 13-digit GTIN, it is appended as a
// fragment (#gtin=...) — the site does not read it in v1, so the user pastes
// it into the lookup box. No data is sent anywhere by this extension.
document.getElementById("audit").addEventListener("click", function () {
  var value = document.getElementById("gtin").value.trim();
  var url = "https://etienne0101-lab.github.io/EcoTracker/";
  if (/^\d{13}$/.test(value)) url += "#gtin=" + value;
  chrome.tabs.create({ url: url });
});
