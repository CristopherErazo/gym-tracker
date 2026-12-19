// Export files: share them (Android share sheet → Google Drive etc.) or fall back to a download.
export async function shareOrDownload(files, { title = 'Gym Tracker export' } = {}) {
  const fileObjs = files.map(({ name, text, type }) => new File([text], name, { type }));
  if (navigator.canShare && navigator.canShare({ files: fileObjs })) {
    try {
      await navigator.share({ files: fileObjs, title });
      return 'shared';
    } catch (e) {
      if (e.name === 'AbortError') return 'cancelled';
      // Fall through to download on other errors.
    }
  }
  for (const f of fileObjs) {
    const url = URL.createObjectURL(f);
    const a = document.createElement('a');
    a.href = url;
    a.download = f.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  return 'downloaded';
}

export function pickFile(accept = '.json,application/json') {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = async () => resolve(input.files[0] ? await input.files[0].text() : null);
    input.click();
  });
}

export function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}
