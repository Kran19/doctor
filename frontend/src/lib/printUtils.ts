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

const escapeHtml = (input: string) =>
  String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Sync live form field values (inputs, textareas, selects) into cloned DOM
 * so user-edited fields print with their current visible values.
 */
function syncFormValuesIntoClone(source: HTMLElement, clone: HTMLElement) {
  const srcInputs = source.querySelectorAll('input, textarea, select');
  const clnInputs = clone.querySelectorAll('input, textarea, select');
  srcInputs.forEach((srcEl, idx) => {
    const clnEl = clnInputs[idx];
    if (!clnEl) return;
    if (srcEl instanceof HTMLInputElement && clnEl instanceof HTMLInputElement) {
      if (srcEl.type === 'checkbox' || srcEl.type === 'radio') {
        if (srcEl.checked) clnEl.setAttribute('checked', 'checked');
        else clnEl.removeAttribute('checked');
      } else {
        clnEl.setAttribute('value', srcEl.value);
      }
    } else if (srcEl instanceof HTMLTextAreaElement && clnEl instanceof HTMLTextAreaElement) {
      clnEl.textContent = srcEl.value;
    } else if (srcEl instanceof HTMLSelectElement && clnEl instanceof HTMLSelectElement) {
      const opts = clnEl.querySelectorAll('option');
      opts.forEach((opt, i) => {
        if (i === srcEl.selectedIndex) opt.setAttribute('selected', 'selected');
        else opt.removeAttribute('selected');
      });
    }
  });
}

// Standalone clean A4 Print Engine for isolated, high-contrast document printing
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

  // Extract stylesheet rules from parent document (excluding any hidden-body print rules overridden below)
  const pageStyles = typeof document !== 'undefined'
    ? Array.from(document.querySelectorAll('link[rel="stylesheet"], style'))
        .map(el => el.outerHTML)
        .join('\n')
    : '';

  const safeTitle = escapeHtml(docTitle);
  const sanitizedClone = sourceEl.cloneNode(true) as HTMLElement;
  syncFormValuesIntoClone(sourceEl, sanitizedClone);
  sanitizedClone.querySelectorAll('script, iframe, object, embed, .no-print').forEach(node => node.remove());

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
      margin: 10mm 12mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }
    html, body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background: #FFFFFF !important;
      color: #0F172A !important;
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      height: auto !important;
      overflow: visible !important;
      line-height: 1.5;
    }
    /* Force full visibility inside isolated print frame regardless of global @media print rules */
    html, body, #medflow-print-root, #medflow-print-root * {
      visibility: visible !important;
    }
    #medflow-print-root {
      display: block !important;
      position: static !important;
      width: 100% !important;
      max-width: 100% !important;
      height: auto !important;
      max-height: none !important;
      overflow: visible !important;
      background: #FFFFFF !important;
      color: #0F172A !important;
      padding: 0 !important;
      margin: 0 !important;
      box-shadow: none !important;
      border: none !important;
    }
    .no-print,
    .no-print *,
    button:not(.print-visible) {
      display: none !important;
      visibility: hidden !important;
    }
    .page-break {
      page-break-after: always !important;
      break-after: page !important;
      height: 0;
      display: block;
    }
    table {
      border-collapse: collapse !important;
      width: 100% !important;
      min-width: 0 !important;
      page-break-inside: auto;
    }
    thead {
      display: table-header-group;
    }
    tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    th, td {
      border: 1px solid #CBD5E1;
      padding: 6px 8px;
      color: #0F172A;
      word-break: break-word;
    }
    th {
      background-color: #F1F5F9 !important;
      font-weight: 700;
    }
    img {
      max-width: 100% !important;
      height: auto !important;
      break-inside: avoid;
    }
    @media print {
      html, body, #medflow-print-root, #medflow-print-root * {
        visibility: visible !important;
      }
      .no-print, .no-print *, button:not(.print-visible) {
        display: none !important;
        visibility: hidden !important;
      }
    }
  </style>
</head>
<body>
  <div id="medflow-print-root">${sanitizedClone.innerHTML}</div>
</body>
</html>`);
  frameDoc.close();

  const triggerPrint = () => {
    try {
      const win = iframe.contentWindow;
      if (!win) {
        window.print();
        return;
      }
      const cleanup = () => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      };
      win.onafterprint = cleanup;
      win.focus();
      win.print();
      setTimeout(cleanup, 60000);
    } catch (err) {
      console.error('Print iframe error:', err);
      window.print();
    }
  };

  // Wait for any images inside the print frame to load (max 1.2s wait)
  const imgs = Array.from(frameDoc.querySelectorAll('img'));
  if (imgs.length === 0) {
    setTimeout(triggerPrint, 250);
  } else {
    let done = false;
    const finishOnce = () => {
      if (done) return;
      done = true;
      setTimeout(triggerPrint, 150);
    };
    Promise.all(
      imgs.map(img =>
        img.complete
          ? Promise.resolve()
          : new Promise<void>(resolve => {
              img.onload = () => resolve();
              img.onerror = () => resolve();
            })
      )
    ).then(finishOnce);
    setTimeout(finishOnce, 1200);
  }
};
