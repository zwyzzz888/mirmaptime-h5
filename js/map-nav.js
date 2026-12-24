/**
 * 地图页分组导航（移动端友好，自动按当前页所属分组注入）
 * ------------------------------------------------------------
 * 两组严格独立：
 *  - 实在专属副本活动地图页 → 只显示实在专属组导航，返回 shizai.html
 *  - 通用地图页（跑路 + 副本）→ 只显示通用组导航，返回 index.html
 *
 * 在 map_*.html 中引入 <script src="js/map-nav.js" defer></script> 即可。
 */
(function () {
    'use strict';

    var GROUPS = {
        shizai: {
            title: '实在专属地图',
            home: 'shizai.html',
            homeLabel: '实在资料站',
            groups: [
                {
                    title: '实在专属副本活动地图',
                    items: [
                        ['map_ygbq.html', '远古比奇不迷路'],
                        ['map_jinlong.html', '蛇谷金蛇流程不迷路'],
                        ['map_txdy.html', '天下第一关不迷路'],
                        ['map_fox.html', '狐狸洞不迷路']
                    ]
                }
            ]
        },
        common: {
            title: '地图导航',
            home: 'index.html',
            homeLabel: '主页',
            groups: [
                {
                    title: '跑路不迷路',
                    items: [
                        ['map_all.html', '大地图跑路'],
                        ['map_biqi.html', '骷髅僵尸不迷路'],
                        ['map_wm.html', '沃玛不迷路'],
                        ['map_wgd.html', '蜈蚣洞不迷路'],
                        ['map_smz.html', '石墓阵不迷路'],
                        ['map_zm.html', '祖玛不迷路'],
                        ['map_cyxg.html', '赤月峡谷不迷路']
                    ]
                },
                {
                    title: '副本不迷路',
                    items: [
                        ['map_zones_andian.html', '山洞(未知暗殿)不迷路'],
                        ['map_zones_jiangshi.html', '僵尸副本不迷路'],
                        ['map_zones_wugong.html', '蜈蚣(地牢)副本不迷路'],
                        ['map_zones_duojiao.html', '多角副本不迷路'],
                        ['map_zones_shouren.html', '兽人副本不迷路'],
                        ['map_zones_woma.html', '沃玛副本不迷路'],
                        ['map_zones_shimu.html', '石墓副本不迷路'],
                        ['map_zones_zm.html', '祖玛副本不迷路'],
                        ['map_zones_chiyue.html', '赤月副本不迷路'],
                        ['map_zones_kulou.html', '骷髅副本不迷路']
                    ]
                }
            ]
        }
    };

    function currentFile() {
        var path = (window.location.pathname || '').replace(/\\/g, '/');
        return path.substring(path.lastIndexOf('/') + 1).toLowerCase();
    }

    function pickGroup(file) {
        var shizaiItems = GROUPS.shizai.groups[0].items;
        for (var i = 0; i < shizaiItems.length; i++) {
            if (shizaiItems[i][0].toLowerCase() === file) return 'shizai';
        }
        return 'common';
    }

    function esc(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function init() {
        var file = currentFile();
        var key = pickGroup(file);
        var conf = GROUPS[key];

        var nav = document.createElement('nav');
        nav.className = 'map-nav map-nav-' + key;
        nav.setAttribute('aria-label', conf.title);

        var groupsHtml = conf.groups.map(function (g) {
            var itemsHtml = g.items.map(function (item, idx) {
                var href = item[0], label = item[1];
                var isCurrent = href.toLowerCase() === file;
                return '<li><a href="' + esc(href) + '"' +
                    (isCurrent ? ' class="map-nav-current" aria-current="page"' : '') + '>' +
                    '<span class="map-nav-num">' + (idx + 1) + '</span>' +
                    '<span>' + esc(label) + '</span></a></li>';
            }).join('');
            return '<div class="map-nav-group">' +
                '<div class="map-nav-group-title">' + esc(g.title) + '</div>' +
                '<ul class="map-nav-list">' + itemsHtml + '</ul></div>';
        }).join('');

        nav.innerHTML =
            '<div class="map-nav-bar">' +
                '<button type="button" class="map-nav-toggle" aria-expanded="false">' +
                    '<span class="map-nav-title">' + esc(conf.title) + '</span>' +
                    '<span class="map-nav-caret" aria-hidden="true">▾</span>' +
                '</button>' +
                '<a class="map-nav-home" href="' + esc(conf.home) + '">← ' + esc(conf.homeLabel) + '</a>' +
            '</div>' +
            '<div class="map-nav-body">' + groupsHtml + '</div>';

        // 注入到 .container 内部，与下方图片区域同宽
        var container = document.querySelector('.container');
        if (container) {
            container.insertBefore(nav, container.firstChild);
        } else if (document.body.firstChild) {
            document.body.insertBefore(nav, document.body.firstChild);
        } else {
            document.body.appendChild(nav);
        }

        var toggle = nav.querySelector('.map-nav-toggle');
        function setOpen(open) {
            nav.classList.toggle('map-nav-open', open);
            toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        }
        toggle.addEventListener('click', function () {
            setOpen(!nav.classList.contains('map-nav-open'));
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
