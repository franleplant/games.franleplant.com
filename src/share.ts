export function shareButton(
  button: HTMLElement,
  text: () => string,
  query = "",
  shared?: () => void,
) {
  const url = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!.href + query;
  const label = button.textContent;
  let timer: number | undefined;
  button.onclick = async () => {
    const message = text();
    if (navigator.share) {
      try {
        await navigator.share({ title: document.title, text: message, url });
        shared?.();
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    const content = message + (message.endsWith("\n") ? "" : " ") + url;
    try {
      await navigator.clipboard.writeText(content);
      shared?.();
      button.textContent = "Copied!";
      clearTimeout(timer);
      timer = window.setTimeout(() => (button.textContent = label), 1800);
    } catch {
      window.prompt("Copy to share", content);
    }
  };
}
