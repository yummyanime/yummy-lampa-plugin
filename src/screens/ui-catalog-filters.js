(function (window) {
    'use strict';

    var FIRST_YEAR = 1960;

    // Next year is there for announced titles. The oldest ones are few and share
    // an entry; its lower bound keeps titles without a year out.
    function singleYears(t, currentYear) {
        var result = [];
        for (var year = currentYear + 1; year >= FIRST_YEAR; year--) {
            result.push({key: 'year' + year, title: String(year), value: {from_year: year, to_year: year}});
        }
        result.push({key: 'older', title: t('catalog_filter_older').replace('{year}', FIRST_YEAR), value: {from_year: 1900, to_year: FIRST_YEAR - 1}});
        return result;
    }

    // `account`: a viewer is signed in. The server refuses the filter by lists
    // without an account.
    function definitions(t, currentYear, account) {
        currentYear = Number(currentYear) || new Date().getFullYear();
        var fields = [
            {
                key: 'type',
                title: t('catalog_filter_type'),
                values: [
                    {key: 'all', title: t('catalog_filter_all'), value: ''},
                    {key: 'tv', title: t('catalog_filter_tv'), value: 'tv'},
                    {key: 'movie', title: t('catalog_filter_movie'), value: 'movie'},
                    {key: 'shortfilm', title: t('catalog_filter_shortfilm'), value: 'shortfilm'},
                    {key: 'ova', title: 'OVA', value: 'ova'},
                    {key: 'ona', title: 'ONA', value: 'ona'},
                    {key: 'special', title: t('catalog_filter_special'), value: 'special'},
                    {key: 'shorttv', title: t('catalog_filter_shorttv'), value: 'shorttv'}
                ]
            },
            {
                key: 'status',
                title: t('catalog_filter_status'),
                values: [
                    {key: 'all', title: t('catalog_filter_all'), value: ''},
                    {key: 'ongoing', title: t('catalog_filter_ongoing'), value: 'ongoing'},
                    {key: 'released', title: t('catalog_filter_released'), value: 'released'},
                    {key: 'announcement', title: t('catalog_filter_announced'), value: 'announcement'}
                ]
            },
            {
                key: 'year',
                title: t('catalog_filter_year'),
                values: [
                    {key: 'all', title: t('catalog_filter_all'), value: null},
                    {key: 'last3', title: t('catalog_filter_last_3_years'), value: {from_year: currentYear - 2, to_year: currentYear}},
                    {key: 'last5', title: t('catalog_filter_last_5_years'), value: {from_year: currentYear - 4, to_year: currentYear}},
                    {key: 'from2020', title: t('catalog_filter_from_2020'), value: {from_year: 2020}},
                    {key: 'from2010', title: t('catalog_filter_from_2010'), value: {from_year: 2010}}
                ].concat(singleYears(t, currentYear))
            },
            {
                key: 'season',
                title: t('catalog_filter_season'),
                values: [
                    {key: 'all', title: t('catalog_filter_all'), value: ''},
                    {key: 'winter', title: t('season_1'), value: '1'},
                    {key: 'spring', title: t('season_2'), value: '2'},
                    {key: 'summer', title: t('season_3'), value: '3'},
                    {key: 'fall', title: t('season_4'), value: '4'}
                ]
            },
            {
                // The site's scale: 1 G, 2 PG, 3 PG-13, 4 R-17+, 5 R+. Titles
                // without a rating match none of these.
                key: 'age',
                title: t('detail_age_rating'),
                values: [
                    {key: 'all', title: t('catalog_filter_all'), value: ''},
                    {key: 'kids', title: t('catalog_filter_age_kids'), value: '1,2'},
                    {key: 'teen', title: t('catalog_filter_age_teen'), value: '1,2,3'},
                    {key: 'no-r-plus', title: t('catalog_filter_age_no_r_plus'), value: '1,2,3,4'}
                ]
            }
        ];
        // The lists left out: 0 watching, 1 planned, 2 watched, 3 dropped,
        // 4 favourites, 5 postponed.
        if (account) fields.push({
            key: 'lists',
            title: t('catalog_filter_lists'),
            values: [
                {key: 'all', title: t('catalog_filter_lists_show'), value: ''},
                {key: 'started', title: t('catalog_filter_lists_started'), value: '0,2,3'},
                {key: 'any', title: t('catalog_filter_lists_any'), value: '0,1,2,3,4,5'}
            ]
        });
        return fields;
    }

    function isSet(value) {
        return value !== undefined && value !== null && value !== '';
    }

    function currentValue(params, field) {
        params = params || {};
        if (field.key === 'type') return String(params.types || '');
        if (field.key === 'status') return String(params.status || '');
        if (field.key === 'season') return String(params.season || '');
        if (field.key === 'age') return String(params.min_age || '');
        if (field.key === 'lists') return String(params.exclude_list || '');
        if (field.key === 'year') {
            var from = isSet(params.from_year) ? Number(params.from_year) : null;
            var to = isSet(params.to_year) ? Number(params.to_year) : null;
            return {from_year: from, to_year: to};
        }
        return '';
    }

    function selected(field, params) {
        var current = currentValue(params, field);
        return field.values.filter(function (item) {
            if (field.key !== 'year') return String(item.value || '') === String(current || '');
            var value = item.value || {};
            return (value.from_year || null) === current.from_year && (value.to_year || null) === current.to_year;
        })[0] || field.values[0];
    }

    function apply(params, field, value) {
        var result = Object.assign({}, params || {});
        result.offset = 0;
        if (field.key === 'type') {
            if (value) result.types = value;
            else delete result.types;
        } else if (field.key === 'status') {
            if (value) result.status = value;
            else delete result.status;
        } else if (field.key === 'season') {
            if (value) result.season = value;
            else delete result.season;
        } else if (field.key === 'age') {
            if (value) result.min_age = value;
            else delete result.min_age;
        } else if (field.key === 'lists') {
            if (value) result.exclude_list = value;
            else delete result.exclude_list;
        } else if (field.key === 'year') {
            delete result.from_year;
            delete result.to_year;
            if (value && isSet(value.from_year)) result.from_year = Number(value.from_year);
            if (value && isSet(value.to_year)) result.to_year = Number(value.to_year);
        }
        return result;
    }

    function activeCount(params) {
        params = params || {};
        return (isSet(params.types) ? 1 : 0) +
            (isSet(params.status) ? 1 : 0) +
            (isSet(params.season) ? 1 : 0) +
            (isSet(params.min_age) ? 1 : 0) +
            (isSet(params.exclude_list) ? 1 : 0) +
            (isSet(params.from_year) || isSet(params.to_year) ? 1 : 0);
    }

    function clear(params) {
        var result = Object.assign({}, params || {});
        ['types', 'status', 'season', 'min_age', 'from_year', 'to_year', 'exclude_list'].forEach(function (key) { delete result[key]; });
        result.offset = 0;
        return result;
    }

    function signature(params) {
        params = params || {};
        return [params.types || 'all', params.status || 'all', params.from_year || 'any', params.to_year || 'any', params.season || 'all'].join('-') +
            (params.min_age ? '-age' + String(params.min_age).replace(/,/g, '') : '') +
            (params.exclude_list ? '-without' + String(params.exclude_list).replace(/,/g, '') : '');
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.CatalogFilters = window.LampaYaniCatalogFilters = {
        definitions: definitions,
        selected: selected,
        apply: apply,
        clear: clear,
        activeCount: activeCount,
        signature: signature
    };
}(window));
