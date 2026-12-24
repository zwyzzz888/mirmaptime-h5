/**
 * 通用图片放大查看器 (Lightbox)
 * ------------------------------------------------------------
 * 用法：在页面引入 css/image-viewer.css 与 js/image-zoom.js，
 * 给需要放大的 <img> 加上 class="zoomable"（或 .responsive-img / .map-img）。
 *
 * 可选坐标功能（用于地图坐标查询页）：
 *   <img class="zoomable" src="..." data-coord-w="200" data-coord-h="200">
 *   data-coord-w / data-coord-h 表示整张图对应的游戏坐标范围，
 *   点击/移动时按图片实际显示比例换算，缩放或窄屏下依然准确。
 */
(function () {
    'use strict';

    var overlay, stage, imgEl, infoEl, coordEl, toastEl, prevBtn, nextBtn;
    var items = [];          // { el, src, alt, coordW, coordH }
    var current = 0;
    var scale = 1;
    var offsetX = 0, offsetY = 0;
    var MIN = 1, MAX = 4, STEP = 0.5;
    var coordMode = false;
    var toastTimer = null;

    // 触摸/指针状态
    var pointers = new Map();
    var dragging = false;
    var dragMoved = false;
    var startX = 0, startY = 0;
    var baseOffsetX = 0, baseOffsetY = 0;
    var pinchStartDist = 0, pinchStartScale = 1;
    var lastTap = 0;

    function init() {
        // 收集页面中可放大的图片
        var nodes = document.querySelectorAll('.zoomable, .responsive-img, .map-img, #mypic, #mypic2');
        nodes = Array.prototype.slice.call(nodes);
        // 去重并保持文档顺序
        var seen = [];
        nodes.forEach(function (el) {
            if (el.tagName === 'IMG' && seen.indexOf(el) === -1) {
                seen.push(el);
            }
        });
        if (!seen.length) return;

        items = seen.map(function (el) {
            return {
                el: el,
                src: el.getAttribute('src'),
                alt: el.getAttribute('alt') || '',
                coordW: parseFloat(el.getAttribute('data-coord-w')) || 0,
                coordH: parseFloat(el.getAttribute('data-coord-h')) || 0
            };
        });

        buildOverlay();
        items.forEach(function (item, i) {
            item.el.addEventListener('click', function (e) {
                e.preventDefault();
                open(i);
            });
        });
    }

    function buildOverlay() {
        overlay = document.createElement('div');
        overlay.className = 'lb-overlay';
        overlay.innerHTML =
            '<div class="lb-toolbar">' +
                '<div class="lb-toolbar-group">' +
                    '<button class="lb-btn" data-act="close" aria-label="关闭">✕</button>' +
                    '<span class="lb-info"></span>' +
                '</div>' +
                '<div class="lb-toolbar-group">' +
                    '<button class="lb-btn" data-act="out" aria-label="缩小">−</button>' +
                    '<button class="lb-btn" data-act="reset" aria-label="还原">1:1</button>' +
                    '<button class="lb-btn" data-act="in" aria-label="放大">＋</button>' +
                '</div>' +
            '</div>' +
            '<div class="lb-stage"><img class="lb-img" alt=""></div>' +
            '<button class="lb-nav lb-nav-prev" data-act="prev" aria-label="上一张">‹</button>' +
            '<button class="lb-nav lb-nav-next" data-act="next" aria-label="下一张">›</button>' +
            '<div class="lb-footer"><span class="lb-coord" style="display:none"></span></div>' +
            '<div class="lb-toast"></div>';

        document.body.appendChild(overlay);

        stage = overlay.querySelector('.lb-stage');
        imgEl = overlay.querySelector('.lb-img');
        // 禁用图片原生拖拽，避免 PC 拖动平移被浏览器默认拖图打断
        imgEl.setAttribute('draggable', 'false');
        stage.addEventListener('dragstart', function (e) { e.preventDefault(); });
        infoEl = overlay.querySelector('.lb-info');
        coordEl = overlay.querySelector('.lb-coord');
        toastEl = overlay.querySelector('.lb-toast');
        prevBtn = overlay.querySelector('.lb-nav-prev');
        nextBtn = overlay.querySelector('.lb-nav-next');

        overlay.addEventListener('click', function (e) {
            var act = e.target.getAttribute && e.target.getAttribute('data-act');
            if (act === 'close') close();
            else if (act === 'in') setScale(scale + STEP);
            else if (act === 'out') setScale(scale - STEP);
            else if (act === 'reset') resetTransform();
            else if (act === 'prev') show(current - 1);
            else if (act === 'next') show(current + 1);
            else if (e.target === overlay || e.target === stage) close();
        });

        coordEl.addEventListener('click', function (e) {
            e.stopPropagation();
            copyCoord();
        });

        document.addEventListener('keydown', function (e) {
            if (!overlay.classList.contains('lb-open')) return;
            if (e.key === 'Escape') close();
            else if (e.key === 'ArrowLeft') show(current - 1);
            else if (e.key === 'ArrowRight') show(current + 1);
            else if (e.key === '+' || e.key === '=') setScale(scale + STEP);
            else if (e.key === '-') setScale(scale - STEP);
            else if (e.key === '0') resetTransform();
        });

        bindGestures();
    }

    function bindGestures() {
        stage.addEventListener('pointerdown', function (e) {
            pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pointers.size === 1) {
                dragging = true;
                dragMoved = false;
                startX = e.clientX;
                startY = e.clientY;
                baseOffsetX = offsetX;
                baseOffsetY = offsetY;
                imgEl.classList.add('lb-dragging');
            } else if (pointers.size === 2) {
                var p = Array.from(pointers.values());
                pinchStartDist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
                pinchStartScale = scale;
                dragging = false;
            }
            if (stage.setPointerCapture) {
                try { stage.setPointerCapture(e.pointerId); } catch (_) {}
            }
        });

        stage.addEventListener('pointermove', function (e) {
            if (pointers.has(e.pointerId)) {
                pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
            }
            if (pointers.size === 2 && pinchStartDist > 0) {
                var p = Array.from(pointers.values());
                var dist = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
                setScale(pinchStartScale * dist / pinchStartDist);
                dragMoved = true;
                return;
            }
            if (dragging && pointers.size === 1) {
                var dx = e.clientX - startX;
                var dy = e.clientY - startY;
                if (Math.abs(dx) > 6 || Math.abs(dy) > 6) dragMoved = true;
                if (scale > 1) {
                    offsetX = baseOffsetX + dx;
                    offsetY = baseOffsetY + dy;
                    applyTransform();
                }
            }
            // 坐标模式下，鼠标/手指移动或拖动时实时显示坐标
            if (coordMode) {
                showCoordAt(e.clientX, e.clientY);
            }
        });

        function endPointer(e) {
            var wasTap = dragging && !dragMoved && pointers.size === 1;
            pointers.delete(e.pointerId);
            if (pointers.size < 2) pinchStartDist = 0;
            if (pointers.size === 0) {
                dragging = false;
                imgEl.classList.remove('lb-dragging');
            }
            // 注意：setPointerCapture 后 e.target 为 stage，故用几何位置判断是否点在图片上
            if (wasTap && pointOnImg(e.clientX, e.clientY)) {
                var now = Date.now();
                if (now - lastTap < 300) {
                    setScale(scale > 1 ? MIN : 2);
                    lastTap = 0;
                } else {
                    lastTap = now;
                    if (coordMode) {
                        showCoordAt(e.clientX, e.clientY);
                        copyCoord();
                    }
                }
            }
        }
        stage.addEventListener('pointerup', endPointer);
        stage.addEventListener('pointercancel', endPointer);

        // PC 端滚轮缩放（以鼠标位置为中心）
        stage.addEventListener('wheel', function (e) {
            if (!overlay.classList.contains('lb-open')) return;
            e.preventDefault();
            var factor = e.deltaY < 0 ? 1.25 : 1 / 1.25;
            zoomAt(scale * factor, e.clientX, e.clientY);
            if (coordMode) showCoordAt(e.clientX, e.clientY);
        }, { passive: false });
    }

    function pointOnImg(clientX, clientY) {
        var r = imgEl.getBoundingClientRect();
        return clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom;
    }

    function open(index) {
        current = index;
        overlay.classList.add('lb-open');
        document.body.style.overflow = 'hidden';
        show(current);
    }

    function close() {
        overlay.classList.remove('lb-open');
        document.body.style.overflow = '';
        pointers.clear();
        dragging = false;
    }

    function show(index) {
        if (index < 0 || index >= items.length) return;
        current = index;
        var item = items[current];
        resetTransform();
        imgEl.src = item.src;
        imgEl.alt = item.alt;
        coordMode = item.coordW > 0 && item.coordH > 0;
        coordEl.style.display = coordMode ? 'inline-block' : 'none';
        coordEl.textContent = coordMode ? '点击图片查看坐标' : '';
        delete coordEl.dataset.value;

        var total = items.length;
        var label = (item.alt && item.alt !== 'Smiley face') ? item.alt : '';
        infoEl.textContent = (total > 1 ? (current + 1) + ' / ' + total : '') +
            (label ? (total > 1 ? ' · ' : '') + label : '');
        prevBtn.style.display = total > 1 ? 'flex' : 'none';
        nextBtn.style.display = total > 1 ? 'flex' : 'none';
        prevBtn.disabled = current === 0;
        nextBtn.disabled = current === total - 1;
    }

    function applyTransform() {
        imgEl.style.transform = 'translate(' + offsetX + 'px,' + offsetY + 'px) scale(' + scale + ')';
    }

    function resetTransform() {
        scale = 1;
        offsetX = 0;
        offsetY = 0;
        applyTransform();
    }

    function setScale(s) {
        scale = Math.max(MIN, Math.min(MAX, s));
        if (scale === 1) {
            offsetX = 0;
            offsetY = 0;
        }
        applyTransform();
    }

    // 以屏幕点 (clientX, clientY) 为中心缩放，保证鼠标下的图点不偏移
    function zoomAt(s, clientX, clientY) {
        var next = Math.max(MIN, Math.min(MAX, s));
        var ratio = next / scale;
        var rect = stage.getBoundingClientRect();
        var cx = rect.left + rect.width / 2;
        var cy = rect.top + rect.height / 2;
        offsetX = (offsetX - (clientX - cx)) * ratio + (clientX - cx);
        offsetY = (offsetY - (clientY - cy)) * ratio + (clientY - cy);
        scale = next;
        if (scale === 1) {
            offsetX = 0;
            offsetY = 0;
        }
        applyTransform();
    }

    function showCoordAt(clientX, clientY) {
        var item = items[current];
        if (!coordMode || !item) return;
        var rect = imgEl.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        var rx = (clientX - rect.left) / rect.width;
        var ry = (clientY - rect.top) / rect.height;
        if (rx < 0 || rx > 1 || ry < 0 || ry > 1) return;
        var x = Math.floor(rx * item.coordW);
        var y = Math.floor(ry * item.coordH);
        coordEl.textContent = 'X:' + x + '  Y:' + y + '（点击复制）';
        coordEl.dataset.value = 'X:' + x + ', Y:' + y;
    }

    function copyCoord() {
        var val = coordEl.dataset.value;
        if (!val) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(val).then(function () {
                showToast('已复制 ' + val);
            }).catch(function () {
                showToast(val);
            });
        } else {
            showToast(val);
        }
    }

    function showToast(msg) {
        toastEl.textContent = msg;
        toastEl.classList.add('lb-show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            toastEl.classList.remove('lb-show');
        }, 1500);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
