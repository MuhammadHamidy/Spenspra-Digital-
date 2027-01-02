'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

function isEnhanceableSelect(el) {
  if (!el || el.tagName !== 'SELECT') return false;
  if (el.disabled || el.multiple) return false;
  if (Number(el.size) > 1) return false;
  if (el.dataset?.nativeSelect === 'true') return false;
  return true;
}

function readSelectItems(selectEl) {
  const items = [];
  const children = Array.from(selectEl.children || []);
  let optionIndex = 0;

  for (const child of children) {
    if (child.tagName === 'OPTGROUP') {
      items.push({
        type: 'group',
        key: `g-${child.label}-${items.length}`,
        label: child.label || '',
      });
      const groupDisabled = Boolean(child.disabled);
      for (const opt of Array.from(child.children || [])) {
        if (opt.tagName !== 'OPTION') continue;
        if (opt.hidden) continue;
        items.push({
          type: 'option',
          key: `o-${optionIndex}`,
          index: optionIndex,
          value: opt.value,
          label: opt.textContent?.trim() || opt.label || opt.value,
          disabled: groupDisabled || Boolean(opt.disabled),
          selected: Boolean(opt.selected),
        });
        optionIndex += 1;
      }
    } else if (child.tagName === 'OPTION') {
      if (child.hidden) continue;
      items.push({
        type: 'option',
        key: `o-${optionIndex}`,
        index: optionIndex,
        value: child.value,
        label: child.textContent?.trim() || child.label || child.value,
        disabled: Boolean(child.disabled),
        selected: Boolean(child.selected),
      });
      optionIndex += 1;
    }
  }

  return items;
}

function findNextEnabledIndex(items, fromIndex, direction) {
  const options = items.filter((it) => it.type === 'option');
  if (options.length === 0) return -1;

  let pos = options.findIndex((it) => it.index === fromIndex);
  for (let step = 0; step < options.length; step += 1) {
    if (pos === -1) {
      pos = direction >= 0 ? 0 : options.length - 1;
    } else {
      pos = (pos + direction + options.length) % options.length;
    }
    if (!options[pos].disabled) return options[pos].index;
  }
  return -1;
}

export default function GlobalSelectDropdown() {
  const [mounted, setMounted] = useState(false);
  const [state, setState] = useState(null);
  const activeSelectRef = useRef(null);
  const popoverRef = useRef(null);
  const stateRef = useRef(null);
  stateRef.current = state;

  useEffect(() => {
    setMounted(true);
  }, []);

  const closeMenu = useCallback((returnFocus = false) => {
    const el = activeSelectRef.current;
    if (el) {
      el.removeAttribute('data-sp-select-open');
      if (returnFocus && document.contains(el)) {
        el.focus();
      }
    }
    activeSelectRef.current = null;
    setState(null);
  }, []);

  const openMenu = useCallback((selectEl) => {
    if (!isEnhanceableSelect(selectEl)) return;

    const prev = activeSelectRef.current;
    if (prev && prev !== selectEl) {
      prev.removeAttribute('data-sp-select-open');
    }

    const items = readSelectItems(selectEl);
    const optionItems = items.filter((it) => it.type === 'option');
    if (optionItems.length === 0) return;

    const rect = selectEl.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 8;
    const gap = 6;
    const estimatedHeight = Math.min(280, Math.max(48, items.length * 38 + 14));

    const spaceBelow = Math.max(0, viewportH - rect.bottom - margin - gap);
    const spaceAbove = Math.max(0, rect.top - margin - gap);
    const openUp = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(280, openUp ? spaceAbove : spaceBelow));

    const width = Math.min(Math.max(rect.width, 180), viewportW - margin * 2);
    const left = Math.min(Math.max(rect.left, margin), Math.max(margin, viewportW - width - margin));

    const style = {
      left: `${Math.round(left)}px`,
      width: `${Math.round(width)}px`,
      maxHeight: `${Math.round(maxHeight)}px`,
      ...(openUp
        ? { bottom: `${Math.round(viewportH - rect.top + gap)}px`, top: 'auto' }
        : { top: `${Math.round(rect.bottom + gap)}px`, bottom: 'auto' }),
    };

    const selectedOpt = optionItems.find((it) => it.selected && !it.disabled);
    const fallbackOpt = optionItems.find((it) => !it.disabled);
    const highlightedIndex = selectedOpt ? selectedOpt.index : fallbackOpt ? fallbackOpt.index : -1;
    const portalTarget = selectEl.closest('dialog[open]') || document.body;

    selectEl.setAttribute('data-sp-select-open', 'true');
    activeSelectRef.current = selectEl;
    setState({
      items,
      style,
      highlightedIndex,
      portalTarget,
      label: selectEl.getAttribute('aria-label') || selectEl.name || 'Pilihan',
    });
  }, []);

  const commitValue = useCallback(
    (nextValue) => {
      const selectEl = activeSelectRef.current;
      closeMenu(true);
      if (!selectEl || !document.contains(selectEl)) return;

      if (selectEl.value !== nextValue) {
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLSelectElement.prototype,
          'value'
        )?.set;
        if (setter) {
          setter.call(selectEl, nextValue);
        } else {
          selectEl.value = nextValue;
        }
        selectEl.dispatchEvent(new Event('input', { bubbles: true }));
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
    },
    [closeMenu]
  );

  useEffect(() => {
    if (!state || state.highlightedIndex < 0) return;
    const pop = popoverRef.current;
    if (!pop) return;
    const target = pop.querySelector(`[data-sp-opt-index="${state.highlightedIndex}"]`);
    if (target && typeof target.scrollIntoView === 'function') {
      target.scrollIntoView({ block: 'nearest' });
    }
  }, [state?.highlightedIndex, state?.items]);

  useEffect(() => {
    const handleMouseDown = (e) => {
      const target = e.target;
      if (popoverRef.current && popoverRef.current.contains(target)) {
        return;
      }

      if (e.button === 0 && isEnhanceableSelect(target)) {
        e.preventDefault();
        if (activeSelectRef.current === target) {
          closeMenu(true);
        } else {
          target.focus();
          openMenu(target);
        }
        return;
      }

      if (activeSelectRef.current) {
        closeMenu(false);
      }
    };

    const handleKeyDown = (e) => {
      const current = stateRef.current;

      if (!current) {
        const target = e.target;
        if (
          isEnhanceableSelect(target) &&
          (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown' || e.key === 'ArrowUp')
        ) {
          e.preventDefault();
          openMenu(target);
        }
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu(true);
        return;
      }

      if (e.key === 'Tab') {
        closeMenu(false);
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const dir = e.key === 'ArrowDown' ? 1 : -1;
        setState((prev) =>
          prev
            ? {
                ...prev,
                highlightedIndex: findNextEnabledIndex(prev.items, prev.highlightedIndex, dir),
              }
            : null
        );
        return;
      }

      if (e.key === 'Home' || e.key === 'End') {
        e.preventDefault();
        setState((prev) => {
          if (!prev) return null;
          const enabled = prev.items.filter((it) => it.type === 'option' && !it.disabled);
          if (enabled.length === 0) return prev;
          const targetOpt = e.key === 'Home' ? enabled[0] : enabled[enabled.length - 1];
          return { ...prev, highlightedIndex: targetOpt.index };
        });
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const opt = current.items.find(
          (it) => it.type === 'option' && it.index === current.highlightedIndex && !it.disabled
        );
        if (opt) {
          commitValue(opt.value);
        }
      }
    };

    const handleResize = () => {
      if (activeSelectRef.current) closeMenu(false);
    };

    const handleScroll = (e) => {
      if (!activeSelectRef.current) return;
      if (popoverRef.current && popoverRef.current.contains(e.target)) return;
      closeMenu(false);
    };

    document.addEventListener('mousedown', handleMouseDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleResize);
    window.addEventListener('scroll', handleScroll, true);

    return () => {
      document.removeEventListener('mousedown', handleMouseDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('scroll', handleScroll, true);
      if (activeSelectRef.current) {
        activeSelectRef.current.removeAttribute('data-sp-select-open');
        activeSelectRef.current = null;
      }
    };
  }, [closeMenu, commitValue, openMenu]);

  if (!mounted || !state || !state.portalTarget) return null;

  return createPortal(
    <div
      ref={popoverRef}
      role="listbox"
      aria-label={state.label}
      className="sp-select-popover"
      style={state.style}
    >
      {state.items.map((item) => {
        if (item.type === 'group') {
          return (
            <div key={item.key} className="sp-select-group" role="presentation">
              {item.label}
            </div>
          );
        }
        const isHighlighted = state.highlightedIndex === item.index;
        return (
          <button
            key={item.key}
            type="button"
            role="option"
            data-sp-opt-index={item.index}
            aria-selected={item.selected}
            disabled={item.disabled}
            onMouseDown={(e) => e.preventDefault()}
            onMouseEnter={() => {
              if (!item.disabled) {
                setState((prev) => (prev ? { ...prev, highlightedIndex: item.index } : null));
              }
            }}
            onClick={() => {
              if (!item.disabled) commitValue(item.value);
            }}
            className={`sp-select-item${item.selected ? ' is-selected' : ''}${
              isHighlighted ? ' is-highlighted' : ''
            }`}
          >
            <span className="truncate">{item.label}</span>
            {item.selected && (
              <svg
                className="sp-select-check"
                width="15"
                height="15"
                viewBox="0 0 256 256"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M229.66,77.66l-128,128a8,8,0,0,1-11.32,0l-56-56a8,8,0,0,1,11.32-11.32L96,188.69,218.34,66.34a8,8,0,0,1,11.32,11.32Z" />
              </svg>
            )}
          </button>
        );
      })}
    </div>,
    state.portalTarget
  );
}
