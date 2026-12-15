<?php
/*
Plugin Name: BioHealth Diseinua (DMZ)
Description: Intranetaren diseinu korporatibo bera (berdea + urdina) web publikoan. CSS lokala, kanpo-mendekotasunik gabe.
*/
add_action('wp_enqueue_scripts', function () {
    $f = __DIR__ . '/biohealth-diseinua.css';
    wp_enqueue_style('bh-diseinua', content_url('mu-plugins/biohealth-diseinua.css'), array(), filemtime($f));
}, 99);
add_filter('wp_resource_hints', function ($urls, $relation) {
    if ($relation !== 'preconnect') { return $urls; }
    return array_values(array_filter($urls, function ($u) {
        $h = is_array($u) ? ($u['href'] ?? '') : $u;
        return strpos($h, 'fonts.googleapis.com') === false && strpos($h, 'fonts.gstatic.com') === false;
    }));
}, 99, 2);
