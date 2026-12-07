import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';

type Option = { value:string; label:string };

export function CanvasSelect({ label, value, options, placeholder, onChange }: {
  label:string; value:string; options:Option[]; placeholder:string; onChange:(value:string)=>void;
}) {
  const id = useId();
  const wrapper = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const search = useRef({text:'',time:0});
  const [open,setOpen] = useState(false);
  const [active,setActive] = useState(-1);
  const selected = options.findIndex(option=>option.value===value);

  function close() {
    if (popup.current?.matches(':popover-open')) popup.current.hidePopover();
    setOpen(false);
  }

  function show(index = selected < 0 ? 0 : selected) {
    if (!options.length) return;
    const menu = popup.current!;
    const button = trigger.current!;
    if (typeof menu.showPopover === 'function') {
      const rect = button.getBoundingClientRect();
      const width = Math.min(Math.max(rect.width,185),window.innerWidth-16);
      const above = rect.top-12;
      const below = window.innerHeight-rect.bottom-12;
      const flip = below < Math.min(240,options.length*34+10) && above>below;
      menu.dataset.layer = 'top';
      menu.style.width = width+'px';
      menu.style.left = Math.max(8,Math.min(rect.left,window.innerWidth-width-8))+'px';
      menu.style.maxHeight = Math.max(0,Math.min(flip ? above : below,240))+'px';
      menu.style.top = flip ? 'auto' : rect.bottom+5+'px';
      menu.style.bottom = flip ? window.innerHeight-rect.top+5+'px' : 'auto';
      menu.showPopover();
    }
    search.current = {text:'',time:0};
    setActive(index);
    setOpen(true);
  }

  useEffect(() => {
    if (!open) return;
    const outside = (event:PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) close();
    };
    const onWheel = (event:WheelEvent) => {
      if (!popup.current?.contains(event.target as Node)) close();
    };
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('wheel',onWheel,true);
    window.addEventListener('resize',close);
    return () => {
      document.removeEventListener('pointerdown',outside,true);
      document.removeEventListener('wheel',onWheel,true);
      window.removeEventListener('resize',close);
    };
  },[open]);

  useEffect(() => {
    if (open && !options.length) close();
  },[open,options.length]);

  useEffect(() => {
    if (open) popup.current?.children[active]?.scrollIntoView({block:'nearest'});
  },[open,active]);

  function commit(index:number) {
    const option = options[index];
    if (option) onChange(option.value);
    close();
    trigger.current?.focus({preventScroll:true});
  }

  function keys(event:KeyboardEvent<HTMLButtonElement>) {
    const {key} = event;
    event.stopPropagation();
    if (key === 'Tab') { close(); return; }
    if (key === 'Escape' && open) { event.preventDefault(); close(); return; }
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (['Enter',' ','ArrowDown','ArrowUp','Home','End'].includes(key)) {
      event.preventDefault();
      const last = options.length-1;
      if (!open) show(key === 'Home' ? 0 : key === 'End' || key === 'ArrowUp' && selected < 0 ? last : undefined);
      else if (key === 'Enter' || key === ' ') commit(active);
      else setActive(key === 'Home' ? 0 : key === 'End' ? last : Math.max(0,Math.min(last,active+(key==='ArrowDown'?1:-1))));
      return;
    }
    if (key.length !== 1 || event.nativeEvent.isComposing) return;
    const now = Date.now();
    const letter = key.toLocaleLowerCase();
    const prefix = now-search.current.time < 650 ? search.current.text+letter : letter;
    search.current = {text:prefix,time:now};
    const index = options.findIndex(option=>option.label.toLocaleLowerCase().startsWith(prefix));
    if (index < 0) return;
    event.preventDefault();
    if (!open) show(index);
    else setActive(index);
  }

  return <div className="mov-canvas-select nodrag nopan" ref={wrapper}>
    <button type="button" role="combobox" aria-label={label} aria-haspopup="listbox"
      aria-expanded={open} aria-controls={id} aria-activedescendant={open && active>=0 ? id+'-'+active : undefined}
      disabled={!options.length} ref={trigger} onBlur={close} onKeyDown={keys} onKeyUp={event=>event.stopPropagation()}
      onClick={()=>open ? close() : show()}>
      <span>{options[selected]?.label || placeholder}</span><i className="mov-canvas-chevron" aria-hidden="true" />
    </button>
    <div id={id} ref={popup} role="listbox" aria-label={label} popover="manual"
      className="mov-canvas-select-popup nowheel" data-open={open} onWheel={event=>event.stopPropagation()}>
      {options.map((option,index)=><div key={option.value} id={id+'-'+index} role="option"
        aria-selected={index===selected} data-active={index===active} title={option.label}
        onPointerMove={()=>setActive(index)} onMouseDown={event=>event.preventDefault()} onClick={()=>commit(index)}>
        <span>{option.label}</span>{index===selected && <span aria-hidden="true">✓</span>}
      </div>)}
    </div>
  </div>;
}
