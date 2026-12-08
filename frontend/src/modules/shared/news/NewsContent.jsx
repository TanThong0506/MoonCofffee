import { createElement, useLayoutEffect, useMemo, useRef, useState } from 'react';
import MediaImage from '../../../components/MediaImage';

const tags = new Set(['p', 'div', 'span', 'br', 'h1', 'h2', 'h3', 'strong', 'b', 'em', 'i',
  'u', 's', 'strike', 'blockquote', 'ol', 'ul', 'li', 'a', 'img']);
const ignored = new Set(['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'template']);
const quillClass = /^ql-(align-(center|right|justify)|indent-[1-8])$/;

const safeUrl = (value, image = false) => {
  if (!value?.trim()) return undefined;
  if (image && /^data:image\/(png|jpe?g|gif|webp|bmp|avif);base64,[a-z0-9+/=\s]+$/i.test(value)) return value;
  try {
    const url = new URL(value, window.location.origin);
    if (['http:', 'https:'].includes(url.protocol) || (!image && url.protocol === 'mailto:')) return url.href;
  } catch {
    return undefined;
  }
  return undefined;
};

function renderNode(node, key) {
  if (node.nodeType === 3) return node.nodeValue;
  if (node.nodeType !== 1) return null;
  const tag = node.localName;
  if (ignored.has(tag)) return null;
  const children = [...node.childNodes].map(renderNode);
  if (!tags.has(tag)) return createElement('span', { key }, children);
  if (tag === 'a') {
    return createElement(tag, { key, href: safeUrl(node.getAttribute('href')), target: '_blank', rel: 'noreferrer' }, children);
  }
  if (tag === 'img') {
    const src = safeUrl(node.getAttribute('src'), true);
    return src ? createElement(MediaImage, { key, src, alt: node.getAttribute('alt') || '' }) : null;
  }
  const className = [...node.classList].filter((name) => quillClass.test(name)).join(' ') || undefined;
  const style = { color: node.style.color || undefined, backgroundColor: node.style.backgroundColor || undefined };
  const props = { key, className, style };
  if (tag === 'li' && node.getAttribute('data-list') === 'bullet') props.style.listStyleType = 'disc';
  return tag === 'br' ? createElement(tag, props) : createElement(tag, props, children);
}

export function NewsContent({ content, className, photos, photoKey }) {
  const isEditorial = photos != null;
  const reading = useRef(null);
  const [columnWidth, setColumnWidth] = useState(0);
  const hasSupportingPhotos = (photos?.length ?? 0) > 1;

  useLayoutEffect(() => {
    if (!hasSupportingPhotos) return;
    const element = reading.current;
    setColumnWidth(element.clientWidth);
    if (!window.ResizeObserver) return;
    const observer = new ResizeObserver(([entry]) => setColumnWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [hasSupportingPhotos]);

  const { body, textBlocks } = useMemo(() => {
    const template = document.createElement('template');
    const raw = content || '';
    if (/&lt;\/?[a-z]/i.test(raw) && !/<\/?[a-z]/i.test(raw)) {
      const decoder = document.createElement('textarea');
      decoder.innerHTML = raw;
      template.innerHTML = decoder.value;
    } else {
      template.innerHTML = raw;
    }
    const nodes = [...template.content.childNodes];
    if (!isEditorial) return { body: nodes.map(renderNode), textBlocks: [] };
    const body = nodes.flatMap((node, index) => {
      if (node.nodeType !== 3) return [renderNode(node, index)];
      return node.nodeValue.split(/\r?\n[\t ]*\r?\n/).filter((text) => text.trim())
        .map((text, paragraph) => <p key={index + '-' + paragraph}>{text.trim()}</p>);
    }).filter(Boolean);
    const textBlocks = hasSupportingPhotos ? nodes.flatMap((node) => {
      if (node.nodeType !== 3 && (node.nodeType !== 1 || ignored.has(node.localName))) return [];
      const copy = node.cloneNode(true);
      copy.querySelectorAll?.('br').forEach((br) => br.replaceWith('\n'));
      return copy.textContent.trim().split(/\r?\n/).map((text) => text.trim()).filter(Boolean);
    }) : [];
    return { body, textBlocks };
  }, [content, hasSupportingPhotos, isEditorial]);

  // Estimate the lines beside the first floated image. Extra photos need room for their own rows.
  const inlineWidth = columnWidth - Math.min(columnWidth * .3, 160) - 18;
  const charactersPerLine = Math.max(18, Math.floor(inlineWidth / 8));
  const textLines = textBlocks.reduce((total, text) => total + Math.ceil(text.length / charactersPerLine), 0);
  const inlineCount = textLines >= 10 ? 3 : textLines >= 6 ? 2 : 1;
  const renderPhoto = (photo, index) => (
    <figure key={photo} className="coffee-news-photo" data-side={index % 2 ? 'end' : 'start'} data-order={index + 1}>
      <MediaImage src={photo} alt="" deliveryWidth={420} loading={index === 0 ? 'eager' : 'lazy'}
        data-catalog-image={index === 0 ? photoKey : undefined} />
    </figure>
  );
  const trailingPhotos = photos?.slice(inlineCount) ?? [];
  return (
    <div ref={reading} className={className}>
      {photos?.slice(0, inlineCount).map(renderPhoto)}
      {body}
      {trailingPhotos.length > 0 && <div className="coffee-news-end-photos">
        {trailingPhotos.map((photo, index) => renderPhoto(photo, inlineCount + index))}
      </div>}
    </div>
  );
}
