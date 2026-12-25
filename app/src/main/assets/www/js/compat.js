// رسالة واضحة بدل شاشة فارغة إذا كان محرك العرض في الجهاز قديماً جداً
setTimeout(function () {
  if (!window.appReady) document.getElementById('app').innerHTML = '<p style="padding:40px 24px;font-size:18px;line-height:1.8">يحتاج التطبيق إلى نسخة أحدث من Android System WebView. حدّثها من متجر Google Play ثم افتح التطبيق مرة ثانية. ملفاتك محفوظة.</p>';
}, 9000);
