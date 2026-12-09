import React, { useRef, useEffect, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import styles from './Dropdown.module.css';

export const Dropdown = ({ trigger, items, align = 'right', className = '' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const toggle = (e) => {
    e.stopPropagation();
    setIsOpen(!isOpen);
  };

  if (!isOpen && items.length === 0) return null;

  return (
    <div ref={wrapperRef} className={`${styles.wrapper} ${className}`}>
      <button
        ref={triggerRef}
        className={styles.trigger}
        onClick={toggle}
        aria-haspopup="true"
        aria-expanded={isOpen}
        type="button"
      >
        {trigger}
        {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
      </button>

      {isOpen && (
        <div
          className={`${styles.menu} ${align === 'right' ? styles.alignRight : ''}`}
          role="menu"
        >
          {items.map((item, index) => (
            <button
              key={item.key || index}
              className={`${styles.item} ${item.danger ? styles.danger : ''} ${item.disabled ? styles.disabled : ''}`}
              onClick={() => {
                if (!item.disabled) {
                  item.onClick?.();
                  setIsOpen(false);
                }
              }}
              disabled={item.disabled}
              role="menuitem"
              tabIndex={item.disabled ? -1 : 0}
              type="button"
            >
              {item.icon && <span className={styles.itemIcon} aria-hidden="true">{item.icon}</span>}
              <span className={styles.itemLabel}>{item.label}</span>
              {item.shortcut && <span className={styles.itemShortcut}>{item.shortcut}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};