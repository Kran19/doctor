export const fallbackCopyText = (text: string) => {
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '-9999px';
    ta.setAttribute('readonly', '');
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
  } catch (err) {
    console.error('Clipboard copy error:', err);
  }
};

// Standalone clean A4 Print Engine for isolated printing
export const printElementA4 = (elementId: string, docTitle: string = 'MedFlow_Clinical_Document') => {
  if (typeof window === 'undefined') return;
  const sourceEl = document.getElementById(elementId);
  if (!sourceEl) {
    window.print();
    return;
  }

  // Remove existing print frame if present
  const oldFrame = document.getElementById('medflow-print-frame');
  if (oldFrame && oldFrame.parentNode) {
    oldFrame.parentNode.removeChild(oldFrame);
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'medflow-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  document.body.appendChild(iframe);

  const frameDoc = iframe.contentWindow?.document;
  if (!frameDoc) {
    window.print();
    return;
  }

  // Extract all existing stylesheet and style rules from parent document
  const pageStyles = typeof document !== 'undefined'
    ? Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
        .map(el => el.outerHTML)
        .join('\n')
    : '';

  frameDoc.open();
  const escapeHtml = (input: string) =>
    String(input)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeTitle = escapeHtml(docTitle);
  const sanitizedClone = sourceEl.cloneNode(true) as HTMLElement;
  sanitizedClone.querySelectorAll('script, iframe, object, embed').forEach(node => node.remove());

  frameDoc.open();
  frameDoc.write(`<!DOCTYPE html>
<html>
<head>
  <title>${safeTitle}</title>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  ${pageStyles}
  <style>
    @page {
      size: A4 portrait;
      margin: 10mm 14mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background: #FFFFFF !important;
      color: #0F172A !important;
      margin: 0 !important;
      padding: 0 !important;
      line-height: 1.5;
    }
    .no-print {
      display: none !important;
    }
    .page-break {
      page-break-after: always !important;
      break-after: page !important;
      height: 0;
      display: block;
    }
    table {
      border-collapse: collapse;
      width: 100%;
    }
    th, td {
      border: 1px solid #CBD5E1;
      padding: 6px 8px;
    }
    th {
      background-color: #F1F5F9 !important;
    }
  </style>
</head>
<body>
  ${sanitizedClone.innerHTML}
</body>
</html>`);
  frameDoc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } catch (err) {
      console.error('Print iframe error:', err);
      window.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 2500);
    }
  }, 300);
};

