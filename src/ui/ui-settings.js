(function (window) {
    'use strict';

    // The YummyAnime section of the Lampa settings, and the account sign-in
    // and sign-out actions it shares with the account screens.

    function create(deps) {
        deps = deps || {};
        var t = deps.t || function (name) { return name; };
        var PLAYBACK_SOURCE_IDS = deps.playbackSourceIds || [];
        var EXPERIMENTAL_PLAYBACK_SOURCE_IDS = deps.experimentalPlaybackSourceIds || [];
        // Sites read through the self-hosted resolver (server/sources.js).
        var RESOLVER_SITE_IDS = ['anidub', 'amedia', 'sameband', 'animebesst'];
        var showUsagePolicy = deps.showUsagePolicy;
        var acknowledgeAllohaWebNotice = deps.acknowledgeAllohaWebNotice;
        var isWebOsPlatform = deps.isWebOsPlatform;
        var playbackSourceDefaultEnabled = deps.playbackSourceDefaultEnabled;
        var playbackSourceLabel = deps.playbackSourceLabel;
        var triggerSettingEnabled = deps.triggerSettingEnabled;
        var migrateLegacyPlayerPreference = deps.migrateLegacyPlayerPreference;
        var externalPlayerAvailable = deps.externalPlayerAvailable;
        var showYummyInput = deps.showYummyInput;

        var authSettingsParamDefinition = null;

        function decorateSettingsSection(item, tone, first) {
            var row = item && item.addClass ? item : $(item || []);
            if (!row.length) return;
            row.addClass('yani-settings-section yani-settings-section--' + tone);
            if (first) row.addClass('yani-settings-section--first');
        }

        function settingsSectionParam(name, label, tone, first, description, component) {
            return {
                component: component || 'yani_options',
                param: {name: name, type: 'title'},
                field: {name: label, description: description || ''},
                onRender: function (item) {
                    decorateSettingsSection(item, tone, first);
                }
            };
        }

        function decorateSettingsEntryGuard(item) {
            var row = item && item.addClass ? item : $(item || []);
            if (row.length) row.addClass('yani-settings-entry-guard');
        }

        // The options page is a component of its own, opened from the menu's button;
        // Lampa's settings list would otherwise show it as one more folder.
        function hideOptionsFromList() {
            if (!Lampa.Settings || !Lampa.Settings.listener || !Lampa.Settings.listener.follow) return;
            Lampa.Settings.listener.follow('open', function (event) {
                if (event && event.name === 'main' && event.body && event.body.find) event.body.find('[data-component="yani_options"]').remove();
            });
        }

        // Every parameter of the options page, in the order it was registered. The
        // page (src/screens/ui-settings-page.js) draws them as its own screen; Lampa's
        // settings list keeps only the essentials.
        var registry = [];
        var pageOpen = false;

        function addParam(definition) {
            registry.push(definition);
            Lampa.SettingsApi.addParam(definition);
        }

        function pageEntries() {
            return registry.filter(function (definition) { return definition.component === 'yani_options'; });
        }

        function setPageOpen(value) { pageOpen = Boolean(value); }

        // Dialogs opened by a setting return to whichever screen they came from.
        function backToSettings() {
            Lampa.Controller.toggle(pageOpen ? 'content' : 'settings');
        }

        function openOptionsPage() {
            if (!Lampa.Activity || !Lampa.Activity.push) return;
            Lampa.Activity.push({
                url: 'yani/settings',
                title: 'YummyAnime · ' + t('options_page_title'),
                component: 'yani_settings'
            });
        }

        // 'confirmed' was a choice up to 0.64.19 and has no name in the list now.
        function migrateSkipTrust() {
            if (!Lampa.Storage || !Lampa.Storage.get) return;
            if (Lampa.Storage.get('yani_skip_trust', 'all') === 'confirmed') Lampa.Storage.set('yani_skip_trust', 'own');
        }

        function addSettings() {
            if (!Lampa.SettingsApi || !Lampa.SettingsApi.addComponent) return;
            migrateLegacyPlayerPreference();
            migrateSkipTrust();

            Lampa.SettingsApi.addComponent({
                component: 'yani',
                icon: '<svg viewBox="0 0 20 20"><path fill="currentColor" d="M18.45 0H1.55A1.55 1.55 0 000 1.55v16.9A1.54 1.54 0 001.55 20h16.9A1.55 1.55 0 0020 18.45V1.55A1.54 1.54 0 0018.45 0Zm-2.83 5.93-2.1 2.66-2.3-5.43a6.95 6.95 0 014.4 2.77Zm-2.9 6.57h-4l2.03-4.8 1.98 4.8Zm-2.37-9.34L7.8 9.06 4.87 5.33c.64-.7 1.4-1.26 2.27-1.65a8.18 8.18 0 013.2-.52ZM3.57 7.39l3.2 4.06-1.56 3.58A6.96 6.96 0 013.57 7.39Zm6.57 9.56c-1.05.01-2.1-.2-3.05-.65l.76-1.8h5.7l.49 1.15a6.93 6.93 0 01-3.9 1.3Zm6.8-7.07a7.8 7.8 0 01-1.17 4L14.55 11l2.17-2.77c.14.54.21 1.1.23 1.65Z"/></svg>',
                name: 'YummyAnime'
            });
            Lampa.SettingsApi.addComponent({component: 'yani_options', icon: '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M4 6h10v2H4zM16 6h4v2h-4zM4 11h4v2H4zM10 11h10v2H10zM4 16h10v2H4zM16 16h4v2h-4z"/></svg>', name: t('options_page_title')});
            hideOptionsFromList();

            // Keep the first focus target deliberately inert. Some TV remotes
            // emit several OK presses and would otherwise open sign-in at once.
            addParam({
                component: 'yani',
                param: {name: 'yani_settings_entry_guard', type: 'button'},
                field: {name: t('settings_entry_guard'), description: t('settings_entry_guard_description')},
                onRender: decorateSettingsEntryGuard,
                onChange: function () { return false; }
            });

            addParam(settingsSectionParam('yani_account_title', t('settings_account_section'), 'account', true, '', 'yani'));

            // Keep this row stable: the account page reads the token on every render,
            // so sign-in and sign-out never leave stale conditional settings behind.
            authSettingsParamDefinition = {
                component: 'yani',
                param: {name: 'yani_account_state', type: 'button'},
                field: {name: t('auth_title'), description: settingsAuthDescription()},
                onRender: function (item) {
                    syncSettingsAuthStatus(item);
                },
                onChange: openSettingsLogin
            };
            addParam(authSettingsParamDefinition);
            addParam({
                component: 'yani',
                param: {name: 'yani_auto_sync_progress', type: 'trigger', default: true},
                field: {name: t('auto_sync_progress'), description: t('auto_sync_progress_description')}
            });
            addParam(settingsSectionParam('yani_sync_title', t('settings_sync_section'), 'account', true));
            addParam({
                component: 'yani_options',
                param: {name: 'yani_lampa_timeline_import', type: 'trigger', default: true},
                field: {name: t('lampa_timeline_import'), description: t('lampa_timeline_import_description')}
            });
            addParam({
                component: 'yani_options',
                param: {name: 'yani_auto_manage_lists', type: 'trigger', default: false},
                field: {name: t('auto_manage_lists'), description: t('auto_manage_lists_description')}
            });
            addParam({
                component: 'yani_options',
                param: {name: 'yani_import_shiki', type: 'button'},
                field: {name: t('import_shiki'), description: t('import_shiki_description')},
                onChange: deps.importShikimori
            });
            addParam({
                component: 'yani_options',
                param: {name: 'yani_live_notifications', type: 'trigger', default: true},
                field: {name: t('live_notifications'), description: t('live_notifications_description')},
                onChange: function () { if (window.LampaYaniRealtime) LampaYaniRealtime.check(); }
            });
            addParam({
                component: 'yani_options',
                param: {name: 'yani_after_watch_prompts', type: 'trigger', default: true},
                field: {name: t('after_watch_setting'), description: t('after_watch_setting_description')}
            });

            addParam(settingsSectionParam('yani_quick_title', t('settings_quick_section'), 'interface', false, '', 'yani'));
            addParam(settingsSectionParam('yani_interface_title', t('settings_interface_section'), 'interface'));

            addParam({
                component: 'yani',
                param: {name: 'yani_language', type: 'select', values: {ru: 'Русский', uk: 'Українська', en: 'English'}, default: 'ru'},
                field: {name: t('language_name'), description: t('language_description')},
                onChange: function (value) {
                    if (value && typeof value === 'object') value = value.value;
                    LampaYaniI18n.setLanguage(value);
                    Lampa.Noty.show(t('language_changed'));
                }
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_episode_flags', type: 'trigger', default: true},
                field: {name: t('episode_flags'), description: t('episode_flags_description')}
            });
            addParam({
                component: 'yani_options',
                param: {name: 'yani_skip_fillers', type: 'trigger', default: false},
                field: {name: t('skip_fillers'), description: t('skip_fillers_description')}
            });
            addParam({
                component: 'yani_options',
                param: {name: 'yani_translation_team_badges', type: 'trigger', default: true},
                field: {name: t('translation_team_badges'), description: t('translation_team_badges_description')}
            });
            addParam({
                component: 'yani_options',
                param: {
                    name: 'yani_playback_density',
                    type: 'select',
                    values: {comfortable: t('playback_density_comfortable'), compact: t('playback_density_compact')},
                    default: 'comfortable'
                },
                field: {name: t('playback_density'), description: t('playback_density_description')}
            });

            addParam({
                component: 'yani_options',
                param: {
                    name: 'yani_schedule_weeks',
                    type: 'select',
                    values: {'3': t('schedule_weeks_3'), '5': t('schedule_weeks_5')},
                    default: '3'
                },
                field: {name: t('schedule_weeks'), description: t('schedule_weeks_description')}
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_rating_colors', type: 'trigger', default: true},
                field: {name: t('rating_colors'), description: t('rating_colors_description')}
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_hide_spoilers', type: 'trigger', default: true},
                field: {name: t('hide_spoilers'), description: t('hide_spoilers_description')}
            });

            // Weak TV boxes: no blur, animation, artwork or episode previews.
            addParam({
                component: 'yani_options',
                param: {
                    name: 'yani_light_mode',
                    type: 'select',
                    values: {auto: t('light_mode_auto'), on: t('light_mode_on'), off: t('light_mode_off')},
                    default: 'auto'
                },
                field: {name: t('light_mode'), description: t('light_mode_description')},
                onChange: function () {
                    if (window.LampaYaniUiUtils && LampaYaniUiUtils.applyLightMode) LampaYaniUiUtils.applyLightMode();
                }
            });

            addParam(settingsSectionParam('yani_playback_title', t('settings_playback_section'), 'playback'));

            if (externalPlayerAvailable()) {
                var webOsTarget = isWebOsPlatform();
                addParam({
                    component: 'yani',
                    param: {
                        name: 'yani_playback_target',
                        type: 'select',
                        values: {
                            ask: t('playback_target_ask'),
                            internal: t('playback_target_internal'),
                            external: t(webOsTarget ? 'playback_target_webos' : 'playback_target_external')
                        },
                        default: 'ask'
                    },
                    field: {
                        name: t('player_preference'),
                        description: t(webOsTarget ? 'player_preference_webos_description' : 'player_preference_description')
                    }
                });
            } else {
                if (Lampa.Storage) Lampa.Storage.set('yani_playback_target', 'internal');
                addParam({
                    component: 'yani',
                    param: {name: 'yani_playback_target_locked', type: 'button'},
                    field: {
                        name: t('player_preference') + ': ' + t('playback_target_internal'),
                        description: t('player_preference_non_android_description')
                    },
                    onChange: function () {
                        Lampa.Noty.show(t('player_preference_non_android'));
                    }
                });
            }

            addParam({
                component: 'yani',
                param: {
                    name: 'yani_aniskip',
                    type: 'select',
                    values: {off: t('aniskip_off'), op: t('aniskip_openings'), ed: t('aniskip_endings'), op_ed: t('aniskip_openings_endings'), suggest: t('aniskip_suggest')},
                    default: 'off'
                },
                field: {name: t('aniskip'), description: t('aniskip_description')}
            });

            addParam({
                component: 'yani_options',
                param: {
                    name: 'yani_skip_trust',
                    type: 'select',
                    values: {all: t('skip_trust_all'), own: t('skip_trust_own')},
                    default: 'all'
                },
                field: {name: t('skip_trust'), description: t('skip_trust_description')}
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_skip_extras', type: 'trigger', default: true},
                field: {name: t('skip_extras'), description: t('skip_extras_description')}
            });

            // Openings and endings wait on their own delays, counting down on
            // the skip button.
            [['yani_skip_op_delay', 'skip_op_delay'], ['yani_skip_ed_delay', 'skip_ed_delay']].forEach(function (pair) {
                addParam({
                    component: 'yani_options',
                    param: {name: pair[0], type: 'select', values: skipDelayValues(), default: '0'},
                    field: {name: t(pair[1]), description: t('skip_delay_description')}
                });
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_skip_marks', type: 'trigger', default: true},
                field: {name: t('skip_marks'), description: t('skip_marks_description')}
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_skip_diagnostics', type: 'button'},
                field: {name: t('skip_diagnostics'), description: t('skip_diagnostics_description')},
                onChange: showSkipDiagnostics
            });

            addParam({
                component: 'yani',
                param: {name: 'yani_auto_next', type: 'trigger', default: false},
                field: {name: t('auto_next'), description: t('auto_next_description')}
            });

            // The rest of the options live on a page of their own.
            addParam({
                component: 'yani',
                param: {name: 'yani_open_options', type: 'button'},
                field: {name: t('options_open'), description: t('options_open_description')},
                onChange: openOptionsPage
            });

            // The version and the usage policy are also at the bottom of the
            // YummyAnime menu itself, where a viewer looks for them first.
            addParam({
                component: 'yani',
                param: {name: 'yani_menu_version', type: 'button'},
                field: {
                    name: t('version_label') + ' ' + LampaYaniConfig.version,
                    description: t('official_plugin')
                },
                onChange: showBuildDiagnostics
            });

            addParam({
                component: 'yani',
                param: {name: 'yani_menu_usage_policy', type: 'button'},
                field: {name: t('usage_policy_title'), description: t('usage_policy_settings_description')},
                onChange: showUsagePolicy
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_recovery_same_voice', type: 'trigger', default: deps.sameVoiceRecoveryDefault()},
                field: {name: t('recovery_same_voice'), description: t('recovery_same_voice_description')}
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_marathon', type: 'trigger', default: false},
                field: {name: t('marathon'), description: t('marathon_description')}
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_add_to_lampa_history', type: 'trigger', default: true},
                field: {name: t('add_to_lampa_history'), description: t('add_to_lampa_history_description')}
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_clear_playback_history', type: 'button'},
                field: {name: t('clear_history'), description: t('clear_history_description')},
                onChange: function () {
                    if (Lampa.Storage) Lampa.Storage.set('yani_playback_history', '{}');
                    Lampa.Noty.show(t('history_cleared'));
                }
            });

            addParam(settingsSectionParam('yani_display_sources_title', t('display_sources'), 'sources', false, t('display_sources_description')));
            // What the viewer reads under a source's switch.
            function sourceDescription(sourceId, experimental) {
                var own = {
                    cvh: 'cvh_source_description',
                    sibnet: 'sibnet_source_description',
                    aniliberty: 'aniliberty_source_description',
                    animevost: 'animevost_source_description',
                    yummyplayer: 'yummyplayer_source_description',
                    animeon: 'animeon_source_description'
                };
                if (own[sourceId]) return t(own[sourceId]);
                if (RESOLVER_SITE_IDS.indexOf(sourceId) >= 0) return t('resolver_site_source_description');
                return t(experimental ? 'source_external_support_description' : 'source_visibility_description');
            }

            PLAYBACK_SOURCE_IDS.forEach(function (sourceId) {
                var label = playbackSourceLabel(sourceId);
                var storageKey = 'yani_source_' + sourceId;
                var experimental = EXPERIMENTAL_PLAYBACK_SOURCE_IDS.indexOf(sourceId) >= 0;
                addParam({
                    component: 'yani_options',
                    param: {name: storageKey, type: 'trigger', default: playbackSourceDefaultEnabled(sourceId)},
                    field: {
                        name: label,
                        description: sourceDescription(sourceId, experimental)
                    },
                    onChange: function (value) {
                        if (experimental && triggerSettingEnabled(value, storageKey, false)) {
                            var warnings = {cvh: 'cvh_source_warning', yummyplayer: 'yummyplayer_beta_notice'};
                            var warning = t(warnings[sourceId] || 'source_external_support_warning');
                            Lampa.Noty.show(String(warning).replace(/\{source\}/g, label));
                        }
                    }
                });
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_yummy_probe', type: 'select', default: 'off', values: {
                    off: t('yp_off'), normal: 'A · ' + t('yp_normal'), once: 'B · ' + t('yp_once'), silent: 'C · ' + t('yp_silent')
                }},
                field: {name: t('yp_probe'), description: t('yp_hint')}
            });
            addParam({
                component: 'yani_options',
                param: {name: 'yani_yummy_report', type: 'button'},
                field: {name: t('yp_report')},
                onChange: function () {
                    var lines = window.LampaYaniPlayer.probeReport();
                    if (!lines.length) return Lampa.Noty.show(t('yp_empty'));
                    Lampa.Select.show({
                        title: t('yp_report'),
                        items: lines.map(function (line) { return {title: line}; }),
                        onSelect: backToSettings, onBack: backToSettings
                    });
                }
            });

            addParam(settingsSectionParam('yani_playback_services_title', t('settings_integrations_section'), 'integrations'));

            var resolverUrl = window.LampaYaniResolver ? LampaYaniResolver.baseUrl() : '';
            addParam({
                component: 'yani_options',
                param: {name: 'yani_resolver_server', type: 'button'},
                field: {
                    name: t('resolver_server'),
                    description: t('resolver_server_description') + ': ' + (resolverUrl || t('not_configured'))
                },
                onChange: editResolverServer
            });

            if (resolverUrl) {
                addParam({
                    component: 'yani_options',
                    param: {name: 'yani_resolver_check', type: 'button'},
                    field: {name: t('resolver_check'), description: t('resolver_check_description')},
                    onChange: function () {
                        LampaYaniResolver.health().then(function (payload) {
                            Lampa.Noty.show(t('resolver_ok') + (payload && payload.version ? ' · v' + payload.version : ''));
                        }).catch(function (error) {
                            console.error('[YummyAnime]', error);
                            Lampa.Noty.show(t('resolver_error'));
                        });
                    }
                });
            }

            var corsProxy = window.LampaYaniCorsProxy ? LampaYaniCorsProxy.current() : '';
            addParam({
                component: 'yani_options',
                param: {name: 'yani_cors_proxy_edit', type: 'button'},
                field: {
                    name: t('cors_proxy'),
                    description: t('cors_proxy_description') + ': ' + (corsProxy || t('not_configured'))
                },
                onChange: editCorsProxy
            });

            var lampacUrl = window.LampaYaniLampacResolver ? LampaYaniLampacResolver.baseUrl() : '';
            addParam({
                component: 'yani_options',
                param: {name: 'yani_lampac_server', type: 'button'},
                field: {
                    name: t('lampac_server'),
                    description: t('lampac_server_description') + ': ' + (lampacUrl || t('not_configured'))
                },
                onChange: editLampacServer
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_alloha_iframe', type: 'trigger', default: false},
                field: {name: t('alloha_iframe'), description: t('alloha_iframe_description')},
                onChange: function (value) {
                    if (value === true || value === 'true') acknowledgeAllohaWebNotice();
                }
            });

            addParam(settingsSectionParam('yani_lampa_card_title', t('lampa_card_integration'), 'lampa'));

            addParam({
                component: 'yani_options',
                param: {name: 'yani_lampa_card_rating', type: 'trigger', default: true},
                field: {name: t('lampa_card_rating'), description: t('lampa_card_rating_description')}
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_lampa_card_button', type: 'trigger', default: true},
                field: {name: t('lampa_card_button'), description: t('lampa_card_button_description')}
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_lampa_card_watch', type: 'trigger', default: true},
                field: {name: t('lampa_card_watch'), description: t('lampa_card_watch_description')}
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_anime_search_button', type: 'trigger', default: true},
                field: {name: t('anime_search_button'), description: t('anime_search_button_description')}
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_lampa_notice_tab', type: 'trigger', default: true},
                field: {name: t('lampa_notice_tab'), description: t('lampa_notice_tab_description')}
            });

            addParam(settingsSectionParam('yani_home_sections_title', t('home_sections'), 'home'));

            [
                ['catalog', 'catalog'],
                ['genres', 'genres'],
                ['search', 'search'],
                ['random', 'random_anime'],
                ['schedule', 'schedule'],
                ['new_translations', 'new_translations'],
                ['continue_watching', 'watch_history'],
                ['user_lists', 'user_lists'],
                ['new_releases', 'new_releases'],
                ['top_rated', 'top_rated'],
                ['personal_feed', 'personal_feed'],
                ['collections', 'collections'],
                ['account', 'account']
            ].forEach(function (section) {
                addParam({
                    component: 'yani_options',
                    param: {name: 'yani_section_' + section[0], type: 'trigger', default: true},
                    field: {name: t(section[1]), description: t('section_visibility_description')}
                });
            });

            addParam(settingsSectionParam('yani_about_title', t('settings_about_section'), 'about'));

            ['discord', 'telegram'].forEach(function (key) {
                addParam({
                    component: 'yani_options',
                    param: {name: 'yani_support_' + key, type: 'button'},
                    field: {name: t('support_' + key), description: t('support_description')},
                    onChange: function () { LampaYaniSupport.open(key, t); }
                });
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_about', type: 'button'},
                field: {
                    name: t('version_name'),
                    description: t('official_plugin') + ' · ' + t('version_label') + ' ' + LampaYaniConfig.version + ' · ' + t('website_description') + ': ' + yummyWebsiteUrl()
                },
                onChange: openYummyWebsite
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_build_diagnostics', type: 'button'},
                field: {
                    name: t('build_diagnostics'),
                    description: buildDiagnosticsDescription()
                },
                onChange: showBuildDiagnostics
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_check_sources', type: 'button'},
                field: {name: t('check_sources'), description: t('check_sources_description')},
                onChange: showSourceCheck
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_self_check', type: 'button'},
                field: {name: t('self_check'), description: t('self_check_description')},
                onChange: showSelfCheck
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_support_report', type: 'button'},
                field: {name: t('support_report'), description: t('support_report_description')},
                onChange: openSupportReport
            });

            addParam({
                component: 'yani_options',
                param: {name: 'yani_usage_policy', type: 'button'},
                field: {name: t('usage_policy_title'), description: t('usage_policy_settings_description')},
                onChange: showUsagePolicy
            });

            // A title row is deliberately non-interactive: the repository URL is
            // reference text, not another settings action or external link.
            addParam({
                component: 'yani_options',
                param: {name: 'yani_repo_notice', type: 'title'},
                field: {name: t('repo_notice')}
            });
        }

        function yummyWebsiteUrl() {
            if (LampaYaniI18n.websiteUrl) return LampaYaniI18n.websiteUrl();
            var language = LampaYaniI18n.getLanguage();
            return language === 'en' || language === 'uk' ? 'https://en.yummyani.me/' : 'https://ru.yummyani.me/';
        }

        function localizedAuthText(key) {
            return String(t(key) || '').replace(/\{site\}/g, yummyWebsiteUrl());
        }

        function settingsAuthDescription() {
            var status = LampaYaniAuth.token() ? t('auth_authorized')
                : LampaYaniAuth.sessionExpired && LampaYaniAuth.sessionExpired() ? t('auth_session_expired')
                : t('auth_not_authorized');
            return t('settings_auth_status') + ': ' + status + ' · ' + localizedAuthText('auth_manage_description');
        }

        function syncSettingsAuthStatus(renderedItem) {
            var description = settingsAuthDescription();
            var authorized = Boolean(LampaYaniAuth.token());
            if (authSettingsParamDefinition) authSettingsParamDefinition.field.description = description;
            var rows = renderedItem && renderedItem.length ? renderedItem : $('.settings-param[data-name="yani_account_state"]');
            rows.each(function () {
                var row = $(this);
                var target = row.find('.settings-param__descr');
                if (target.length) target.text(description);
                else row.append($('<div class="settings-param__descr"></div>').text(description));
                row.toggleClass('yani-settings-auth--authorized', authorized);
            });
        }
        function yummyTitleUrl(card) {
            var slug = card && card.yani_url;
            if (!slug || typeof slug !== 'string') return '';
            if (/^https?:\/\//i.test(slug)) return slug;
            slug = slug.replace(/^\/+/, '').replace(/^catalog\/item\//i, '');
            return yummyWebsiteUrl().replace(/\/$/, '') + '/catalog/item/' + encodeURIComponent(slug);
        }

        function openYummyWebsite() {
            var url = yummyWebsiteUrl();
            if (Lampa.Browser && Lampa.Browser.open) return Lampa.Browser.open(url);
            if (Lampa.External && Lampa.External.open) return Lampa.External.open(url);
            if (Lampa.Utils && Lampa.Utils.open) return Lampa.Utils.open(url);
            if (window.open) return window.open(url, '_blank');
            Lampa.Noty.show(url);
        }

        function buildMetadata() {
            var build = LampaYaniConfig.build || {};
            var type = String(build.type || 'source');
            var typeKey = type === 'production' ? 'build_type_production' : type === 'test' ? 'build_type_test' : 'build_type_source';
            var date = String(build.date || '');
            if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
                try { date = new Date(date).toLocaleString(); } catch (ignoreDate) {}
            }
            return {
                version: String(LampaYaniConfig.version || '—'),
                hash: String(build.hash || '—'),
                date: date || '—',
                type: t(typeKey)
            };
        }

        function buildDiagnosticsDescription() {
            var info = buildMetadata();
            return t('version_label') + ' ' + info.version + ' · ' + info.hash + ' · ' + info.type;
        }

        function showBuildDiagnostics() {
            var info = buildMetadata();
            Lampa.Select.show({
                title: t('build_diagnostics'),
                items: [
                    {title: t('build_version'), subtitle: info.version},
                    {title: t('build_source_hash'), subtitle: info.hash},
                    {title: t('build_date'), subtitle: info.date},
                    {title: t('build_type'), subtitle: info.type}
                ],
                onSelect: function (item) { Lampa.Noty.show(item.subtitle); },
                onBack: function () { backToSettings(); }
            });
        }

        var SELF_CHECK_MARKS = {ok: '✓', warn: '!', fail: '✕', off: '–', info: 'ⓘ'};
        var selfCheckRunning = false;

        function selfCheckSubtitle(row) {
            var notes = [];
            if (row.id === 'device') {
                if (row.plugin) notes.push(t('version_label') + ' ' + row.plugin);
                (row.parts || []).forEach(function (part) {
                    var pair = String(part).split(':');
                    notes.push(pair.length > 1 ? t('self_check_' + pair[0]).replace('{value}', pair[1]) : part);
                });
                if (row.light) {
                    notes.push(t('light_mode') + ': ' + t(row.light.on ? 'light_mode_on' : 'light_mode_off').toLowerCase() +
                        (row.light.setting === 'auto' ? ' (' + t('light_mode_auto').toLowerCase() + (row.light.reason ? ', ' + t('self_check_reason_' + row.light.reason) : '') + ')' : ''));
                }
                return notes.join(' · ');
            }
            if (row.status === 'ok' && row.value !== undefined && row.value !== '') {
                if (row.id === 'yummyplayer') notes.push(t(row.value ? 'self_check_found' : 'self_check_no_episodes').replace('{count}', String(row.value)));
                else if (row.id === 'aniliberty' || row.id === 'animevost') notes.push(t('self_check_found').replace('{count}', String(row.value)));
                else if (row.id === 'resolver') notes.push(t('version_label') + ' ' + row.value);
                else notes.push(String(row.value));
            }
            if (row.id === 'resolver' && row.status === 'warn') notes.push(t('version_label') + ' ' + (row.value || '?'));
            if (row.note) notes.push(t('self_check_' + row.note));
            if (row.disabled) notes.push(t('self_check_source_off'));
            if (row.id === 'yummyplayer' && row.status === 'fail') notes.push(t('self_check_source_no_response'));
            else if (row.error) notes.push(row.error === 'timeout' ? t('self_check_timeout') : row.error);
            if (row.status !== 'off' && row.status !== 'info' && row.ms >= 0 && row.id !== 'live' && row.id !== 'kodik_frames') notes.push(row.ms + ' ms');
            return notes.join(' · ');
        }

        // Settings → Self-check: every service the plugin talks to, checked
        // from this device at once.
        function showSourceCheck() {
            if (selfCheckRunning || !window.LampaYaniSelfCheck) return;
            var sites = window.LampaYaniResolverSources;
            var language = LampaYaniI18n.getLanguage();
            var sources = PLAYBACK_SOURCE_IDS.map(function (id) {
                var site = RESOLVER_SITE_IDS.indexOf(id) >= 0 || id === 'animeon';
                var check = site ? 'resolver' : ['aniliberty', 'animevost', 'yummyplayer'].indexOf(id) >= 0 ? id : 'api';
                if (!deps.sourceEnabled(id)) return {id: id, note: 'self_check_source_off'};
                if (site && sites && !sites.sitesFor(language, deps.sourceEnabled).some(function (item) { return item.id === id; })) {
                    return {id: id, note: 'source_language_off'};
                }
                return {id: id, check: check};
            });
            var checks = LampaYaniSelfCheck.checks.filter(function (check) {
                return sources.some(function (source) { return source.check === check.id; });
            });
            selfCheckRunning = true;
            Lampa.Noty.show(t('self_check_running'));
            LampaYaniSelfCheck.run(checks).then(function (rows) {
                selfCheckRunning = false;
                var items = sources.map(function (source) {
                    var row = rows.filter(function (result) { return result.id === source.check; })[0];
                    var notes = [];
                    if (source.note) notes.push(t(source.note));
                    if (row) {
                        notes.push(t('self_check_' + row.id) + ' ' + SELF_CHECK_MARKS[row.status]);
                        notes.push(selfCheckSubtitle(row));
                        var last = Lampa.Storage.get('yani_source_result_' + source.id, '');
                        notes.push(t(last === 'ok' ? 'source_played' : last === 'fail' ? 'source_failed' : 'source_unknown'));
                    }
                    return {title: playbackSourceLabel(source.id), subtitle: notes.filter(Boolean).join(' · ')};
                });
                items.push({title: t('self_check_again'), again: true});
                Lampa.Select.show({
                    title: t('check_sources'),
                    items: items,
                    onSelect: function (item) {
                        if (item && item.again) return showSourceCheck();
                        backToSettings();
                    },
                    onBack: function () { backToSettings(); }
                });
            }).catch(function (error) {
                selfCheckRunning = false;
                console.warn('[YummyAnime] Source check failed', error);
                backToSettings();
            });
        }

        function showSelfCheck() {
            if (!window.LampaYaniSelfCheck || selfCheckRunning) return;
            selfCheckRunning = true;
            Lampa.Noty.show(t('self_check_running'));
            LampaYaniSelfCheck.run().then(function (rows) {
                selfCheckRunning = false;
                var problems = rows.filter(function (row) { return row.status === 'fail' || row.status === 'warn'; }).length;
                var items = [{title: problems ? t('self_check_problems').replace('{count}', String(problems)) : t('self_check_all_ok'), subtitle: new Date().toLocaleTimeString(window.LampaYaniI18n ? LampaYaniI18n.locale() : undefined), again: true}];
                rows.forEach(function (row) {
                    items.push({
                        title: (SELF_CHECK_MARKS[row.status] || '') + ' ' + t('self_check_' + row.id),
                        subtitle: selfCheckSubtitle(row)
                    });
                });
                items.push({title: t('self_check_again'), again: true});
                Lampa.Select.show({
                    title: t('self_check'),
                    items: items,
                    onSelect: function (item) {
                        if (item && item.again) return showSelfCheck();
                        backToSettings();
                    },
                    onBack: function () { backToSettings(); }
                });
            }).catch(function (error) {
                selfCheckRunning = false;
                console.error('[YummyAnime Self-check]', error);
            });
        }

        function openSupportReport() {
            Lampa.Activity.push({url: 'yani/support-report', title: 'YummyAnime · ' + t('support_report'), component: 'yani_support_report'});
        }

        function openSettingsLogin() {
            Lampa.Activity.push({
                url: 'yani/auth',
                title: 'YummyAnime · ' + t('auth_title'),
                component: 'yani_auth'
            });
        }

        function openAccountLogin() {
            Lampa.Activity.push({
                url: 'yani/auth',
                title: 'YummyAnime · ' + t('auth_title'),
                component: 'yani_auth',
                refresh_account_on_authorized: true
            });
        }

        var accountLogoutPending = false;
        function logoutFromAccount() {
            if (accountLogoutPending) return;
            accountLogoutPending = true;
            LampaYaniAuth.logout().then(function () {
                Lampa.Noty.show(t('logged_out'));
            }).catch(function (error) {
                console.error('[YummyAnime]', error);
                Lampa.Noty.show(t('token_removed'));
            }).then(function () {
                accountLogoutPending = false;
                syncSettingsAuthStatus();
                Lampa.Activity.replace({url: 'yani/account', title: 'YummyAnime ' + t('account'), component: 'yani_account'});
            });
        }

        function editLampacServer() {
            if (!window.LampaYaniLampacResolver) return Lampa.Noty.show(t('lampac_unavailable'));
            showYummyInput({
                title: t('lampac_server_prompt'),
                value: LampaYaniLampacResolver.baseUrl(),
                nosave: true
            }, function (value) {
                value = String(value || '').trim();
                var saved = LampaYaniLampacResolver.setBaseUrl(value);
                if (value && !saved) return Lampa.Noty.show(t('lampac_server_invalid'));
                Lampa.Noty.show(saved ? t('lampac_server_saved') : t('lampac_server_disabled'));
            });
        }

        function skipDelayValues() {
            var values = {'0': t('skip_delay_none')};
            [3, 5, 10].forEach(function (seconds) {
                values[String(seconds)] = t('skip_delay_seconds').replace('{seconds}', String(seconds));
            });
            return values;
        }

        function formatSkipTime(seconds) {
            seconds = Math.max(0, Math.round(Number(seconds) || 0));
            var minutes = Math.floor(seconds / 60);
            var rest = seconds % 60;
            return minutes + ':' + (rest < 10 ? '0' : '') + rest;
        }

        function describeSkipIntervals(intervals) {
            var parts = [];
            [['op', 'skip_diag_opening'], ['ed', 'skip_diag_ending'], ['recap', 'skip_diag_recap']].forEach(function (pair) {
                var item = intervals && intervals[pair[0]];
                if (!item) return;
                var text = t(pair[1]) + ' ' + formatSkipTime(item.start) + '–' + formatSkipTime(item.end);
                var notes = [];
                if (item.source && SKIP_SOURCE_NAMES[item.source]) notes.push(SKIP_SOURCE_NAMES[item.source]);
                parts.push(text + (notes.length ? ' (' + notes.join(', ') + ')' : ''));
            });
            return parts.join(' · ') || t('skip_diag_nothing');
        }

        var SKIP_SOURCE_NAMES = {own: 'YummyAnime', borrowed: 'YummyAnime', aniskip: 'AniSkip'};

        function skipStats() {
            var stats = Lampa.Storage && Lampa.Storage.get ? Lampa.Storage.get('yani_skip_stats', {}) : {};
            if (typeof stats === 'string') {
                try { stats = JSON.parse(stats); } catch (error) { stats = {}; }
            }
            return stats && typeof stats === 'object' ? stats : {};
        }

        function formatSaved(seconds) {
            seconds = Math.max(0, Math.round(Number(seconds) || 0));
            var hours = Math.floor(seconds / 3600);
            var minutes = Math.round((seconds % 3600) / 60);
            if (hours) return t('skip_stats_hours').replace('{hours}', String(hours)).replace('{minutes}', String(minutes));
            return t('skip_stats_minutes').replace('{minutes}', String(minutes));
        }

        // Skips counted on this device and the time they saved.
        function skipStatsItems() {
            var stats = skipStats();
            var counts = [['op', 'skip_stats_openings'], ['ed', 'skip_stats_endings'], ['recap', 'skip_stats_recaps']]
                .map(function (pair) { return t(pair[1]).replace('{count}', String(Number(stats[pair[0]]) || 0)); });
            return [
                {title: t('skip_stats_saved').replace('{time}', formatSaved(stats.seconds)), subtitle: counts.join(' · ')},
                {title: t('skip_stats_reset'), reset_stats: true}
            ];
        }

        // What each source of skip marks answered for the last episode.
        function showSkipDiagnostics() {
            var report = window.LampaYaniSkipSources ? LampaYaniSkipSources.lastReport() : null;
            var items = skipStatsItems();
            if (!report) {
                items.push({title: t('skip_diag_none')});
            } else {
                items.push({
                    title: t('skip_diag_episode').replace('{title}', report.title || '—').replace('{episode}', report.episode || '—'),
                    subtitle: new Date(report.time).toLocaleTimeString(window.LampaYaniI18n ? LampaYaniI18n.locale() : undefined) + (report.length ? ' · ' + formatSkipTime(report.length) : '')
                });
                // YummyAnime's own marks win over the community ones, as in the player.
                items.push({title: t('skip_diag_chosen'), subtitle: describeSkipIntervals(Object.assign({}, report.chosen, report.local))});
                items.push({title: t('skip_diag_local'), subtitle: describeSkipIntervals(report.local)});
                (report.sources || []).forEach(function (row) {
                    var notes = [t('skip_diag_' + row.status)];
                    if (row.cached) notes.push(t('skip_diag_cached'));
                    else if (row.ms >= 0) notes.push(row.ms + ' ms');
                    if (row.error) notes.push(row.error);
                    items.push({
                        title: SKIP_SOURCE_NAMES[row.id] + ': ' + notes.join(' · '),
                        subtitle: row.status === 'ok' ? describeSkipIntervals(row.result) : ''
                    });
                });
            }
            Lampa.Select.show({
                title: t('skip_diagnostics'),
                items: items,
                onSelect: function (item) {
                    if (item && item.reset_stats && Lampa.Storage && Lampa.Storage.set) {
                        Lampa.Storage.set('yani_skip_stats', {});
                        Lampa.Noty.show(t('skip_stats_cleared'));
                    }
                    backToSettings();
                },
                onBack: function () { backToSettings(); }
            });
        }

        function editCorsProxy() {
            if (!window.LampaYaniCorsProxy) return;
            showYummyInput({
                title: t('cors_proxy_prompt'),
                value: LampaYaniCorsProxy.current(),
                nosave: true
            }, function (value) {
                value = String(value || '').trim();
                var saved = LampaYaniCorsProxy.set(value);
                if (value && !saved) return Lampa.Noty.show(t('cors_proxy_invalid'));
                Lampa.Noty.show(saved ? t('cors_proxy_saved') : t('cors_proxy_disabled'));
            });
        }

        function editResolverServer() {
            if (!window.LampaYaniResolver) return Lampa.Noty.show(t('resolver_unavailable'));
            showYummyInput({
                title: t('resolver_server_prompt'),
                value: LampaYaniResolver.baseUrl(),
                nosave: true
            }, function (value) {
                value = String(value || '').trim();
                var saved = LampaYaniResolver.setBaseUrl(value);
                if (value && !saved) return Lampa.Noty.show(t('resolver_server_invalid'));
                Lampa.Noty.show(saved ? t('resolver_server_saved') : t('resolver_server_disabled'));
            });
        }

        return {
            addSettings: addSettings,
            pageEntries: pageEntries,
            setPageOpen: setPageOpen,
            selfCheckSubtitle: selfCheckSubtitle,
            localizedAuthText: localizedAuthText,
            syncSettingsAuthStatus: syncSettingsAuthStatus,
            openSettingsLogin: openSettingsLogin,
            openAccountLogin: openAccountLogin,
            logoutFromAccount: logoutFromAccount
        };
    }

    window.LampaYani = window.LampaYani || {};
    window.LampaYani.Settings = window.LampaYaniSettings = {create: create};
}(window));
