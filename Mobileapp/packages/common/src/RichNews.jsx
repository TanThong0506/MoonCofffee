import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View, Platform } from 'react-native';
import { WebView } from 'react-native-webview';
import { colors } from './ui.jsx';

const decode = (value) => String(value ?? '').replace(/&(#x[\da-f]+|#\d+|amp|nbsp|quot|apos|lt|gt);/gi, (raw, entity) => {
  const key = entity.toLowerCase();
  const named = { amp: '&', nbsp: ' ', quot: '"', apos: "'", lt: '<', gt: '>' };
  if (named[key]) return named[key];
  const code = key.startsWith('#x') ? parseInt(key.slice(2), 16) : Number(key.slice(1));
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : raw;
});

const stripMarkup = (value) => decode(String(value ?? '').replace(/<img\b[^>]*>/gi, '')
  .replace(/<br\b[^>]*\/?\s*>/gi, '\n').replace(/<[^>]*>/g, ''));

export function parseNewsBlocks(value) {
  const html = String(value ?? '').replace(/&lt;(?=\/?(?:p|div|h[1-6]|blockquote|ol|ul|li)\b)/gi, '<')
    .replace(/&gt;/gi, '>');
  const blocks = [];
  const pattern = /<(p|div|h[1-6]|blockquote|li)\b([^>]*)>([\s\S]*?)<\/\1\s*>/gi;
  let match;
  while ((match = pattern.exec(html))) {
    const [, tag, attributes, inner] = match;
    const cls = /class=["']([^"']*)["']/i.exec(attributes)?.[1] ?? '';
    const align = /ql-align-(center|right|justify)/.exec(cls)?.[1] ?? 'left';
    const list = tag.toLowerCase() === 'li'
      ? (/data-list=["']bullet["']/.test(attributes) ? 'bullet' : /data-list=["']ordered["']/.test(attributes) ? 'ordered' : null)
      : null;
    const header = /^h([1-6])$/i.exec(tag)?.[1];
    blocks.push({ tag: header ? `h${Math.min(Number(header), 3)}` : tag.toLowerCase(), list, align,
      html: inner, text: stripMarkup(inner) });
  }
  if (!blocks.length) {
    const paragraphs = stripMarkup(html).replace(/\r/g, '').split(/\n{2,}/);
    return paragraphs.map((text) => ({ tag: 'p', list: null, align: 'left', html: text, text }));
  }
  return blocks;
}

function inlineStyle(tag, attributes) {
  const name = tag.toLowerCase();
  const style = {};
  if (['b', 'strong'].includes(name)) style.fontWeight = '800';
  if (['i', 'em'].includes(name)) style.fontStyle = 'italic';
  if (name === 'u') style.textDecorationLine = 'underline';
  if (['s', 'strike', 'del'].includes(name)) style.textDecorationLine = 'line-through';
  if (name === 'a') { style.color = colors.accent; style.textDecorationLine = 'underline'; }
  const inline = /style=["']([^"']*)["']/i.exec(attributes)?.[1] ?? '';
  const color = /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(inline)?.[1]?.trim();
  const background = /(?:^|;)\s*background-color\s*:\s*([^;]+)/i.exec(inline)?.[1]?.trim();
  const weight = /(?:^|;)\s*font-weight\s*:\s*(bold|[7-9]00)\b/i.exec(inline)?.[1];
  const fontStyle = /(?:^|;)\s*font-style\s*:\s*(italic)\b/i.exec(inline)?.[1];
  const decoration = /(?:^|;)\s*text-decoration(?:-line)?\s*:\s*([^;]+)/i.exec(inline)?.[1]?.trim();
  if (color && /^(#[\da-f]{3,8}|rgb\([\d, %]+\)|[a-z]+)$/i.test(color)) style.color = color;
  if (background && /^(#[\da-f]{3,8}|rgb\([\d, %]+\)|[a-z]+)$/i.test(background)) style.backgroundColor = background;
  if (weight) style.fontWeight = weight === 'bold' ? '800' : weight;
  if (fontStyle) style.fontStyle = fontStyle;
  if (decoration && /^(underline|line-through|underline line-through|line-through underline)$/i.test(decoration)) {
    style.textDecorationLine = decoration;
  }
  return style;
}

function renderInline(html, baseStyle, blockKey) {
  const tokens = String(html ?? '').replace(/<img\b[^>]*>/gi, '').match(/<[^>]+>|[^<]+/g) ?? [];
  const stack = [{}];
  const output = [];
  tokens.forEach((token, index) => {
    if (/^<br\b/i.test(token)) { output.push(<Text key={`${blockKey}-br-${index}`}>\n</Text>); return; }
    const close = token.startsWith('</');
    const tag = /^<\/?([a-z0-9]+)/i.exec(token)?.[1]?.toLowerCase();
    if (!tag) {
      const text = decode(token);
      if (text) output.push(<Text key={`${blockKey}-t-${index}`} style={stack[stack.length - 1]}>{text}</Text>);
    } else if (close) {
      if (stack.length > 1) stack.pop();
    } else if (!['p', 'div', 'h1', 'h2', 'h3', 'blockquote', 'li', 'ul', 'ol'].includes(tag)) {
      stack.push({ ...stack[stack.length - 1], ...inlineStyle(tag, token) });
      if (token.endsWith('/>')) stack.pop();
    }
  });
  return <Text style={baseStyle}>{output}</Text>;
}

export function RichNewsContent({ content, style, afterBlock }) {
  const blocks = parseNewsBlocks(content);
  let ordered = 0;
  return <View style={{ gap: 12 }}>
    {blocks.map((block, index) => {
      const bullet = block.list === 'bullet' || block.tag === 'li' && block.list !== 'ordered';
      if (block.list === 'ordered') ordered += 1;
      else if (!block.list) ordered = 0;
      const prefix = block.list ? `${bullet ? '•' : `${ordered}.`}  ` : '';
      const heading = block.tag.startsWith('h');
      const blockStyle = [style, {
        color: colors.ink, fontSize: block.tag === 'h1' ? 24 : block.tag === 'h2' ? 21 : block.tag === 'h3' ? 18 : 16,
        lineHeight: block.tag === 'h1' ? 31 : 27, textAlign: block.align === 'left' ? 'left' : block.align,
        fontWeight: heading ? '800' : '400', fontStyle: block.tag === 'blockquote' ? 'italic' : 'normal',
        borderLeftWidth: block.tag === 'blockquote' ? 3 : 0, borderColor: colors.border,
      }];
      return <View key={index} style={{ gap: 10 }}>
        <View style={block.tag === 'blockquote' ? { borderLeftWidth: 3, borderColor: colors.border, paddingLeft: 12 } : undefined}>
          {renderInline((prefix ? prefix : '') + block.html, blockStyle, index)}
        </View>
        {afterBlock?.(index, block)}
      </View>;
    })}
  </View>;
}

const toolbar = [
  { key: 'bold', label: 'B', title: 'Đậm' }, { key: 'italic', label: 'I', title: 'Nghiêng' },
  { key: 'underline', label: 'U', title: 'Gạch chân' }, { key: 'strike', label: 'S̶', title: 'Gạch ngang' },
  { key: 'h1', label: 'H1', title: 'Tiêu đề lớn' }, { key: 'h2', label: 'H2', title: 'Tiêu đề' },
  { key: 'quote', label: '❝', title: 'Trích dẫn' }, { key: 'bullet', label: '•', title: 'Danh sách chấm' },
  { key: 'ordered', label: '1.', title: 'Danh sách đánh số' },
  { key: 'color', label: 'A', title: 'Đổi màu chữ' }, { key: 'background', label: '▰', title: 'Tô sáng chữ' },
];

function escapeHtml(value) {
  return String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/\n/g, '<br>');
}

function serialize(blocks) {
  const output = [];
  let listType = null;
  for (const block of blocks) {
    let text = escapeHtml(block.text);
    for (const [key, tag] of [['underline', 'u'], ['strike', 's'], ['italic', 'em'], ['bold', 'strong']]) {
      if (block[key]) text = `<${tag}>${text}</${tag}>`;
    }
    if (block.color || block.background) {
      const inlineStyle = `${block.color ? `color: ${block.color};` : ''}${block.background ? ` background-color: ${block.background};` : ''}`;
      text = `<span style="${inlineStyle.trim()}">${text || '<br>'}</span>`;
    }
    const tag = block.list ? 'li' : block.tag;
    const className = block.align !== 'left' ? ` class="ql-align-${block.align}"` : '';
    const listAttr = block.list ? ` data-list="${block.list}"` : '';
    if (block.list) {
      if (listType !== block.list) {
        if (listType) output.push('</ol>');
        output.push('<ol>');
        listType = block.list;
      }
      output.push(`<li${className}${listAttr}>${text || '<br>'}</li>`);
      continue;
    }
    if (listType) {
      output.push('</ol>');
      listType = null;
    }
    output.push(`<${tag}${className}>${text || '<br>'}</${tag}>`);
  }
  if (listType) output.push('</ol>');
  return output.join('');
}

function editorBlock(block, index) {
  const source = block.html ?? block.text;
  const inlineStyleText = /style=["']([^"']*)["']/i.exec(source)?.[1] ?? '';
  const sourceColor = /(?:^|;)\s*color\s*:\s*([^;]+)/i.exec(inlineStyleText)?.[1]?.trim();
  const sourceBackground = /(?:^|;)\s*background-color\s*:\s*([^;]+)/i.exec(inlineStyleText)?.[1]?.trim();
  return { id: `${Date.now()}-${index}-${Math.random()}`, tag: block.tag, align: block.align,
    list: block.list, text: block.text ?? stripMarkup(source),
    bold: /<(?:b|strong)\b/i.test(source), italic: /<(?:i|em)\b/i.test(source),
    underline: /<u\b/i.test(source), strike: /<(?:s|strike|del)\b/i.test(source),
    color: sourceColor, background: sourceBackground };
}

function blockFrom(value, index) {
  return editorBlock(parseNewsBlocks(value)[0] ?? { tag: 'p', align: 'left', text: '' }, index);
}

function initialBlocks(value) {
  const parsed = parseNewsBlocks(value);
  return (parsed.length ? parsed : [{ tag: 'p', align: 'left', text: '' }]).map(editorBlock);
}

function BlockRichNewsEditor({ value, onChange, disabled = false }) {
  const [blocks, setBlocks] = useState(() => initialBlocks(value));
  const [active, setActive] = useState(0);
  const lastValue = useRef(value);
  useEffect(() => {
    if (value !== lastValue.current) {
      lastValue.current = value;
      setBlocks(initialBlocks(value));
      setActive(0);
    }
  }, [value]);
  const commit = (next) => {
    setBlocks(next);
    const html = serialize(next);
    lastValue.current = html;
    onChange(html);
  };
  const updateActive = (patch) => commit(blocks.map((block, index) => index === active ? { ...block, ...patch } : block));
  const apply = (key) => {
    const current = blocks[active] ?? blocks[0];
    if (key === 'h1' || key === 'h2') updateActive({ tag: current.tag === key ? 'p' : key, list: null });
    else if (key === 'quote') updateActive({ tag: current.tag === 'blockquote' ? 'p' : 'blockquote', list: null });
    else if (key === 'bullet' || key === 'ordered') updateActive({ list: current.list === key ? null : key, tag: 'li' });
    else if (key === 'color') updateActive({ color: current.color ? null : colors.accent });
    else if (key === 'background') updateActive({ background: current.background ? null : colors.tint });
    else updateActive({ [key]: !current[key], list: current.list, tag: current.tag });
  };
  const addParagraph = () => {
    const next = [...blocks.slice(0, active + 1), blockFrom('<p><br></p>', active + 1), ...blocks.slice(active + 1)];
    setActive(active + 1);
    commit(next);
  };
  const removeParagraph = () => {
    if (blocks.length < 2) return;
    const next = blocks.filter((_, index) => index !== active);
    const nextActive = Math.max(0, active - 1);
    setActive(nextActive);
    commit(next);
  };
  return <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 16, overflow: 'hidden', backgroundColor: colors.surface }}>
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, padding: 9, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.tint }}>
      {toolbar.map((item) => {
        const selected = item.key === 'h1' || item.key === 'h2' ? blocks[active]?.tag === item.key
          : item.key === 'quote' ? blocks[active]?.tag === 'blockquote'
            : item.key === 'bullet' || item.key === 'ordered' ? blocks[active]?.list === item.key : blocks[active]?.[item.key];
        return <Pressable key={item.key} accessibilityRole="button" accessibilityLabel={item.title} disabled={disabled}
          onPress={() => apply(item.key)} style={{ minWidth: 38, height: 36, paddingHorizontal: 9, borderRadius: 9,
            alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.accent : colors.surface }}>
          <Text style={{ color: selected ? colors.surface : colors.ink, fontWeight: '800', fontStyle: item.key === 'italic' ? 'italic' : 'normal', textDecorationLine: item.key === 'underline' ? 'underline' : 'none' }}>{item.label}</Text>
        </Pressable>;
      })}
      {['left', 'center', 'right'].map((align) => <Pressable key={align} accessibilityRole="button"
        accessibilityLabel={`Căn ${align === 'left' ? 'trái' : align === 'right' ? 'phải' : 'giữa'}`} disabled={disabled}
        onPress={() => updateActive({ align })} style={{ minWidth: 38, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center',
          backgroundColor: blocks[active]?.align === align ? colors.accent : colors.surface }}>
        <Text style={{ color: blocks[active]?.align === align ? colors.surface : colors.ink, fontWeight: '700' }}>{align === 'left' ? '≡' : align === 'center' ? '≣' : '☰'}</Text>
      </Pressable>)}
      <Pressable accessibilityRole="button" accessibilityLabel="Thêm đoạn" disabled={disabled} onPress={addParagraph}
        style={{ minWidth: 38, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
        <Text style={{ color: colors.ink, fontWeight: '800' }}>＋</Text>
      </Pressable>
      {blocks.length > 1 && <Pressable accessibilityRole="button" accessibilityLabel="Xóa đoạn đang chọn" disabled={disabled}
        onPress={removeParagraph} style={{ minWidth: 38, height: 36, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
        <Text style={{ color: colors.danger, fontWeight: '800' }}>−</Text>
      </Pressable>}
    </View>
    <View style={{ padding: 14, gap: 10 }}>
      {blocks.map((block, index) => <TextInput key={block.id} multiline editable={!disabled} value={block.text}
        onFocus={() => setActive(index)} onChangeText={(text) => commit(blocks.map((item, position) => position === index ? { ...item, text } : item))}
        placeholder={index === 0 ? 'Viết nội dung bài viết…' : 'Đoạn tiếp theo…'} textAlign={block.align}
        style={{ minHeight: block.tag === 'h1' ? 52 : block.tag === 'h2' ? 44 : 64, paddingVertical: 7,
          fontSize: block.tag === 'h1' ? 26 : block.tag === 'h2' ? 22 : 16, lineHeight: block.tag === 'h1' ? 34 : 27,
          color: block.color ?? colors.ink, backgroundColor: block.background ?? 'transparent',
          fontWeight: block.bold || block.tag.startsWith('h') ? '800' : '400', fontStyle: block.italic || block.tag === 'blockquote' ? 'italic' : 'normal',
          textDecorationLine: block.underline ? 'underline' : block.strike ? 'line-through' : 'none',
          borderBottomWidth: index < blocks.length - 1 ? 1 : 0, borderColor: colors.border }} />)}
    </View>
    <Text style={{ paddingHorizontal: 14, paddingBottom: 10, color: colors.muted, fontSize: 11 }}>Định dạng được lưu cùng nội dung bài viết.</Text>
  </View>;
}

function createWordDocument(value) {
  const initial = JSON.stringify(String(value ?? '')).replace(/</g, '\\u003c');
  return `<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1">
    <style>
      *{box-sizing:border-box}html,body{margin:0;padding:0;background:#fffdf9;color:#3b281e;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
      body{padding:0 0 10px}.toolbar{position:sticky;top:0;z-index:2;display:flex;gap:6px;align-items:center;overflow-x:auto;padding:9px;background:#f3e7d5;border:1px solid #e6d4ba;border-radius:14px 14px 0 0;white-space:nowrap}
      button{flex:none;min-width:38px;height:38px;padding:0 10px;border:1px solid #e6d4ba;border-radius:10px;background:#fffdf9;color:#3b281e;font-size:14px;font-weight:700}
      button.active{background:#c99e60;border-color:#c99e60;color:#2d1d13} .divider{width:1px;height:25px;background:#dfc9aa;flex:none}
      #paper{min-height:390px;padding:17px 15px;border:1px solid #e6d4ba;border-top:0;border-radius:0 0 14px 14px;background:#fffdf9}
      #editor{min-height:350px;outline:none;font-size:17px;line-height:1.75;overflow-wrap:anywhere;white-space:normal}
      #editor:empty:before{content:'Bắt đầu viết bài…';color:#a9957f;pointer-events:none}
      #editor p,#editor div{margin:0 0 12px}#editor h1{font-size:28px;line-height:1.3;margin:0 0 14px}#editor h2{font-size:23px;line-height:1.35;margin:0 0 12px}#editor h3{font-size:19px;line-height:1.4;margin:0 0 10px}
      #editor blockquote{margin:12px 0;padding:8px 12px;border-left:3px solid #c99e60;background:#f8f1e6;color:#715638}
      #editor ul,#editor ol{padding-left:25px;margin:8px 0}#editor li{padding-left:2px;margin:4px 0}
      .hint{padding:8px 13px 0;color:#92765a;font-size:12px;line-height:18px}
    </style></head><body>
    <div class="toolbar" role="toolbar" aria-label="Định dạng văn bản">
      <button data-cmd="bold" aria-label="Đậm"><b>B</b></button><button data-cmd="italic" aria-label="Nghiêng"><i>I</i></button>
      <button data-cmd="underline" aria-label="Gạch chân"><u>U</u></button><button data-cmd="strikeThrough" aria-label="Gạch ngang"><s>S</s></button>
      <i class="divider"></i><button data-cmd="formatBlock" data-value="H2">H2</button><button data-cmd="formatBlock" data-value="H3">H3</button>
      <button data-cmd="formatBlock" data-value="BLOCKQUOTE" aria-label="Trích dẫn">❝</button>
      <i class="divider"></i><button data-cmd="insertUnorderedList" aria-label="Danh sách chấm">•</button>
      <button data-cmd="insertOrderedList" aria-label="Danh sách đánh số">1.</button>
      <i class="divider"></i><button data-cmd="justifyLeft" aria-label="Căn trái">☰</button>
      <button data-cmd="justifyCenter" aria-label="Căn giữa">≡</button><button data-cmd="justifyRight" aria-label="Căn phải">☷</button>
      <i class="divider"></i><button data-cmd="foreColor" data-value="#7b4b2a" aria-label="Đổi màu chữ">A</button>
      <button data-cmd="hiliteColor" data-value="#f3dfb8" aria-label="Tô sáng">▰</button>
    </div>
    <div id="paper"><div id="editor" contenteditable="true" spellcheck="true"></div></div>
    <div class="hint">Bôi đen chữ rồi chọn định dạng. Chạm vào dòng trống để tiếp tục viết.</div>
    <script>
      const initialContent=${initial};
      const editor=document.getElementById('editor');
      const allowed=new Set(['P','DIV','H1','H2','H3','BLOCKQUOTE','UL','OL','LI','BR','STRONG','B','EM','I','U','S','DEL','SPAN']);
      function safeHtml(html){
        const template=document.createElement('template');template.innerHTML=html;
        template.content.querySelectorAll('script,style,iframe,object,embed,form,input,button,svg,video,audio').forEach(node=>node.remove());
        [...template.content.querySelectorAll('*')].forEach(node=>{
          if(!allowed.has(node.tagName)){node.replaceWith(...node.childNodes);return;}
          [...node.attributes].forEach(attr=>{
            if(attr.name==='class'&&/^ql-align-(center|right|justify)$/.test(attr.value))return;
            if(attr.name==='style'){
              const declarations=[];
              for(const declaration of attr.value.split(';')){
                const split=declaration.split(':');if(split.length<2)continue;
                const key=split.shift().trim().toLowerCase();const val=split.join(':').trim();
                if(['color','background-color'].includes(key)&&/^(#[\\da-f]{3,8}|rgb\\([\\d, %]+\\)|[a-z]+)$/i.test(val))declarations.push(key+':'+val);
                else if(key==='font-weight'&&/^(bold|[7-9]00)$/i.test(val))declarations.push(key+':'+val);
                else if(key==='font-style'&&/^italic$/i.test(val))declarations.push(key+':'+val);
                else if((key==='text-decoration'||key==='text-decoration-line')&&/^(underline|line-through|underline line-through|line-through underline)$/i.test(val))declarations.push('text-decoration:'+val);
                else if(key==='text-align'&&/^(left|center|right|justify)$/i.test(val)&&val!=='left')node.classList.add('ql-align-'+val);
              }
              if(declarations.length){node.setAttribute('style',declarations.join(';'));return;}
              if(node.classList.contains('ql-align-center')||node.classList.contains('ql-align-right')||node.classList.contains('ql-align-justify')){node.removeAttribute('style');return;}
            }
            node.removeAttribute(attr.name);
          });
        });
        return template.innerHTML;
      }
      function send(type){
        const payload={type,html:safeHtml(editor.innerHTML),height:Math.max(440,document.documentElement.scrollHeight,document.body.scrollHeight)};
        window.ReactNativeWebView?.postMessage(JSON.stringify(payload));
      }
      document.execCommand('styleWithCSS',false,true);
      editor.innerHTML=safeHtml(initialContent);
      document.querySelectorAll('button[data-cmd]').forEach(button=>{
        button.addEventListener('pointerdown',event=>event.preventDefault());
        button.addEventListener('click',()=>{
          editor.focus();const cmd=button.dataset.cmd;document.execCommand(cmd,false,button.dataset.value||null);send('change');
        });
      });
      editor.addEventListener('input',()=>send('change'));
      editor.addEventListener('paste',event=>{
        event.preventDefault();const text=event.clipboardData?.getData('text/plain')||'';
        document.execCommand('insertText',false,text);
      });
      const observer=new ResizeObserver(()=>send('layout'));observer.observe(document.body);
      window.addEventListener('load',()=>send('layout'));setTimeout(()=>send('layout'),80);
    </script></body></html>`;
}

function WordRichNewsEditor({ value, onChange, disabled = false }) {
  const [height, setHeight] = useState(470);
  const [source] = useState(() => createWordDocument(value));
  const latest = useRef({ onChange, height });
  useEffect(() => { latest.current.onChange = onChange; }, [onChange]);
  const handleMessage = (event) => {
    try {
      const message = JSON.parse(event.nativeEvent.data);
      if (message.type === 'change') latest.current.onChange(message.html);
      if (Number.isFinite(message.height)) setHeight((old) => Math.abs(old - message.height) > 6 ? message.height : old);
    } catch { /* Ignore non-editor messages. */ }
  };
  return <View style={{ overflow: 'hidden', borderRadius: 14, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface }}>
    <WebView source={{ html: source }} originWhitelist={['*']} javaScriptEnabled domStorageEnabled
      scrollEnabled={false} onMessage={handleMessage} style={{ height, width: '100%', backgroundColor: colors.surface }}
      pointerEvents={disabled ? 'none' : 'auto'} />
    {disabled && <View pointerEvents="auto" style={{ position: 'absolute', inset: 0, backgroundColor: '#fffdf980' }} />}
  </View>;
}

export function RichNewsEditor(props) {
  if (Platform.OS === 'web') return <BlockRichNewsEditor {...props} />;
  return <WordRichNewsEditor {...props} />;
}
