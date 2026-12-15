(function () {
  'use strict';
  var deferredInstallPrompt = null;
  var landing = document.getElementById('public-landing');
  var guide = document.getElementById('public-install-guide');
  var guideToggle = document.querySelector('#public-landing .public-button-secondary');
  var status = document.getElementById('public-install-status');
  var themeMeta = document.querySelector('meta[name="theme-color"]');
  var appThemeColor = themeMeta ? themeMeta.content : '#0b0f19';

  function setInstallStatus(message) {
    if (status) status.textContent = message;
  }

  window.openCancioneroFromLanding = function () {
    if (!landing) return;
    document.documentElement.classList.remove('public-landing-mode');
    landing.hidden = true;
    landing.setAttribute('aria-hidden', 'true');
    if (themeMeta) themeMeta.content = appThemeColor;
    window.scrollTo(0, 0);
  };

  window.togglePublicInstallGuide = function (forceOpen) {
    if (!guide) return;
    var shouldOpen = typeof forceOpen === 'boolean' ? forceOpen : guide.hidden;
    guide.hidden = !shouldOpen;
    if (guideToggle) guideToggle.setAttribute('aria-expanded', String(shouldOpen));
    if (shouldOpen) guide.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  window.installCancionero = async function () {
    if (!deferredInstallPrompt) {
      window.togglePublicInstallGuide(true);
      setInstallStatus('Sigue los pasos de tu dispositivo. Si tu navegador ofrece una opción de instalación, también puedes utilizarla.');
      return;
    }
    var promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    try {
      await promptEvent.prompt();
      var choice = await promptEvent.userChoice;
      if (choice && choice.outcome === 'accepted') {
        setInstallStatus('¡Perfecto! Cuando termine la instalación, abre Cancionero desde el icono de tu pantalla de inicio.');
      } else {
        window.togglePublicInstallGuide(true);
        setInstallStatus('Puedes instalarlo cuando quieras siguiendo las instrucciones de tu dispositivo.');
      }
    } catch (error) {
      window.togglePublicInstallGuide(true);
      setInstallStatus('No fue posible abrir la instalación automática. Puedes seguir las instrucciones de tu dispositivo.');
    }
  };

  window.addEventListener('beforeinstallprompt', function (event) {
    event.preventDefault();
    deferredInstallPrompt = event;
  });
  window.addEventListener('appinstalled', function () {
    deferredInstallPrompt = null;
    setInstallStatus('Cancionero quedó instalado. Ábrelo desde el icono de tu pantalla de inicio.');
  });
  document.addEventListener('DOMContentLoaded', function () {
    var isVisible = document.documentElement.classList.contains('public-landing-mode');
    if (landing) landing.setAttribute('aria-hidden', String(!isVisible));
    if (isVisible && themeMeta) themeMeta.content = '#f5f8fc';
  });
})();