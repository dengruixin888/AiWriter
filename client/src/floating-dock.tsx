import "./floating-dock.css";
import {
  AnimatePresence,
  MotionValue,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
} from "motion/react";
import { IconLayoutNavbarCollapse } from "@tabler/icons-react";
import { useRef, useState, type ReactNode } from "react";

export type FloatingDockItem = {
  title: string;
  icon: ReactNode;
  href?: string;
  onClick?: () => void;
};

type DockProps = {
  items: FloatingDockItem[];
  className?: string;
};

/** A compact title-bar dock with the same magnetic interaction as the supplied component. */
export function FloatingDock({ items, className }: DockProps) {
  return (
    <>
      <FloatingDockDesktop items={items} className={className} />
      <FloatingDockMobile items={items} className={className} />
    </>
  );
}

function FloatingDockMobile({ items, className }: DockProps) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`floating-dock-mobile ${className ?? ""}`}>
      <AnimatePresence>
        {open && (
          <motion.div className="floating-dock-mobile__menu" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {items.map((item, index) => (
              <motion.a
                key={item.title}
                href={item.href ?? "#"}
                aria-label={item.title}
                title={item.title}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10, transition: { delay: index * 0.04 } }}
                onClick={(event) => {
                  if (item.onClick) {
                    event.preventDefault();
                    item.onClick();
                  }
                  setOpen(false);
                }}
              >
                {item.icon}
              </motion.a>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
      <button type="button" aria-label="打开快捷操作" title="快捷操作" onClick={() => setOpen((value) => !value)}>
        <IconLayoutNavbarCollapse size={18} stroke={1.8} />
      </button>
    </div>
  );
}

function FloatingDockDesktop({ items, className }: DockProps) {
  const mouseX = useMotionValue(Infinity);
  return (
    <motion.div
      className={`floating-dock ${className ?? ""}`}
      onMouseMove={(event) => mouseX.set(event.clientX)}
      onMouseLeave={() => mouseX.set(Infinity)}
      role="toolbar"
      aria-label="快捷操作"
    >
      {items.map((item) => <IconContainer mouseX={mouseX} key={item.title} {...item} />)}
    </motion.div>
  );
}

function IconContainer({ mouseX, title, icon, href = "#", onClick }: FloatingDockItem & { mouseX: MotionValue<number> }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const distance = useTransform(mouseX, (value) => {
    const bounds = ref.current?.getBoundingClientRect() ?? { x: 0, width: 0 };
    return value - bounds.x - bounds.width / 2;
  });
  const width = useSpring(useTransform(distance, [-120, 0, 120], [30, 48, 30]), { mass: 0.12, stiffness: 180, damping: 14 });
  const height = useSpring(useTransform(distance, [-120, 0, 120], [30, 48, 30]), { mass: 0.12, stiffness: 180, damping: 14 });
  const iconSize = useSpring(useTransform(distance, [-120, 0, 120], [16, 25, 16]), { mass: 0.12, stiffness: 180, damping: 14 });
  const [hovered, setHovered] = useState(false);

  return (
    <a
      ref={ref}
      href={href}
      className="floating-dock__item"
      aria-label={title}
      title={title}
      onClick={(event) => {
        if (onClick) {
          event.preventDefault();
          onClick();
        }
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <motion.span className="floating-dock__button" style={{ width, height }}>
        <AnimatePresence>
          {hovered && <motion.span className="floating-dock__tooltip" initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 2 }}>{title}</motion.span>}
        </AnimatePresence>
        <motion.span className="floating-dock__icon" style={{ width: iconSize, height: iconSize }}>{icon}</motion.span>
      </motion.span>
    </a>
  );
}

