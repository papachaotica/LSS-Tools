// ==UserScript==
// @name            Fahrzeugzuweisung Wachenweise
// @namespace       papachaotica.leitstellenspiel.de
// @version         0.9.0.261213
// @description     Prüft und korrigiert Zuweisungen einer Wache, setzt FMS 2/6.
// @author          papachaotica
// @homepage        https://github.com/papachaotica
// @match           https://*.leitstellenspiel.de/buildings/*
// @exclude-match   https://forum.leitstellenspiel.de
// @require         http://localhost:8080/lib/indexedDB.js?v261130
// @require         http://localhost:8080/lib/api-fetch-database-handler.js?v261130
// @run-at          document-idle
// @license         AGPL-3.0-or-later
// @ai              assisted
// ==/UserScript==

'use strict'

const defaults = {
    53: {
        caption: "Dekon-P",
        staff: {
            min: 6,
            training: {
                Feuerwehr: {
                    "dekon_p": { min: 6 },
                },
            },
        },
    },
    63: {
        caption: "GW-Wasserrettung",
        staff: {
            min: 4,
            training: {
                Feuerwehr: {
                    gw_wasserrettung: { all: true },
                },
            },
        },
    },
    65: {
        caption: "LKW 7 Lkr 19 tm",
        staff: {
            training: {
                THW: {
                    gw_wasserrettung: { min: 2 },
                },
            },
        },
    },
    93: {
        caption: "MTW-O",
        staff: {
            training: {
                thw_rescue_dogs: { min: 4 },
            },
        },
    },
    122: {
        caption: "LKW 7 Lbw (FGr E)",
        staff: {
            training: {
                THW: {
                    thw_energy_supply: { min: 1 },
                },
            },
        },
    },
    123: {
        caption: "LKW Lbw (FGr WP)",
        staff: {
            training: {
                THW: {
                    water_damage_pump: { min: 1 },
                },
            },
        },
    },
    135: {
        caption: "Pferdetransporter groß",
        staff: {
            min: 2,
            training: {
                Polizei: {
                    police_horse: { min: 2 },
                },
            },
        },
    },
    137: {
        caption: "Zugfahrzeug Pferdetransport",
        staff: {
            min: 2,
            training: {
                Polizei: {
                    police_horse: { min: 2 },
                },
            },
        },
    },
};

////////////////////////////////////////////////////////////////////////////////

async function personalAssign(progress, html = null, bId) {
    const overwrites = await readKey('settings-personalassign', 'main', configDB) ?? defaults;

    const vehicleTypes = await getVehicleTypes(I18n.locale);
    const pathname = window.location.pathname;
    const bID = bId ?? Number(pathname.match(/^\/buildings\/(\d+)/)?.[1]);

    let vehicles = [];
    const doc = html ?? document;
    for (const row of doc
        .querySelectorAll(`#vehicle_table > tbody > tr`)) {
        const vehicleLink = row.querySelector(`a[href^='/vehicles/']`);
        const vID = Number(
            vehicleLink?.pathname?.match(/^\/vehicles\/(\d+)(?:\/|$)/)?.[1]
        );
        const vTypeID = Number(
            row.querySelector(`[vehicle_type_id]`)?.getAttribute(`vehicle_type_id`)
        );
        const caption = vehicleLink?.textContent.trim() ?? '';
        const fmsElement = row.querySelector('.building_list_fms');
        const fmsClass = [...(fmsElement?.classList ?? [])]
            .find(className => /^building_list_fms_\d+$/.test(className));
        const fms = Number(
            fmsClass?.match(/^building_list_fms_(\d+)$/)?.[1]
        );

        const vType = vehicleTypes[vTypeID];
        const vTypeOverwirte = overwrites[vTypeID];
        const staffMax = vTypeOverwirte?.staff?.max ?? vType.staff?.max ?? 0;
        const staffMin = vTypeOverwirte?.staff?.min ?? vType.staff?.min ?? 0;
        const t = vTypeOverwirte?.staff?.training ?? vType.staff?.training;
        let training = [];
        if (t) {
            const flat = Object.values(t)[0];
            Object.entries(flat).forEach(([key, object]) => {
                const min = object?.min ?? staffMin;
                const max = object?.max ?? staffMax;
                const all = object?.all ?? false;
                training.push({
                    key, min, max, all
                });
            });
        }
        vehicles.push({
            id: vID,
            caption,
            type: vTypeID,
            min: staffMin,
            max: staffMax,
            training,
            fms
        });
        vehicles.sort((a, b) => b.training.length - a.training.length);
    };
    console.log(vehicles);

    const page = await fetch(`/vehicles/${vehicles[0].id}/zuweisung`)
        .then(response => {
            if (!response.ok) throw new Error(`fetch fail ${response.status}`);
            return response.text();
        })
        .then(async text => {
            return new DOMParser().parseFromString(text, 'text/html');
        })
        .catch(error => {
            console.error(error);
            throw new Error('abort fetch faild');
        });

    const personals = [];
    const rows = page.querySelectorAll('#personal_table > tbody > tr');
    const personalTotal = rows.length;
    let done = 0;
    for (const row of rows) {
        done++;
        await progress(done, personalTotal, `verarbeite infos von ${personalTotal} Mitarbeitern`);

        const available = row.cells[2].querySelector('[data-education-key]') ? false : true;
        const id = Number(row.getAttribute('id')
            .replace('personal_', '')
        );
        const name = row.cells[0].textContent;
        const assignmentID = Number(row.cells[3].innerHTML
            .match(/href="\/vehicles\/(\d+)"/)?.[1]
        );
        const trainings = await JSON.parse(row.dataset.filterableBy);
        personals.push({ id, name, assignmentID, trainings, available });
    }
    if (overwrites['reverse'] === true) {
        personals.reverse();
    }
    console.log(personals)


    function assign(vID, person) {
        assignmetns.get(vID).push(person);
        const index = personals.findIndex(p => p.id === person.id);
        personals.splice(index, 1);
    }

    function selectPerson(vehicle) {
        if (vehicle.training.length === 0) {
            return personals.find(p => p.trainings.length === 0 && p.available);
        }
        const availablePerson = personals.find(p =>
            p.available &&
            vehicle.training.every(t => p.trainings.includes(t.key))
        );
        if (availablePerson) return availablePerson;

        const person = personals.find(p =>
            vehicle.training.every(t => p.trainings.includes(t.key))
        );
        if (person) return person;

        const assigned = assignmetns.get(vehicle.id);
        const remainRequire = vehicle.training.filter(t => {
            const count = assigned.filter(p =>
                p.trainings.includes(t.key)
            ).length;
            return count < t.min;
        });
        const needAll = vehicle.training.filter(t => t.all === true);
        const candidates = personals.filter(p =>
            needAll.every(t => p.trainings.includes(t.key)) &&
            (
                remainRequire.length === 0 ||
                remainRequire.some(t => p.trainings.includes(t.key))
            )
        );

        function countMatches(person) {
            return vehicle.training.filter(t =>
                person.trainings.includes(t.key)
            ).length;
        }
        candidates.sort((a, b) => countMatches(b) - countMatches(a));
        return candidates[0];
    }

    const assignmetns = new Map;
    // fill to min with training
    vehicles.forEach(vehicle => {
        const vID = vehicle.id;
        assignmetns.set(vID, []);
        for (let seat = 1; seat <= vehicle.min; seat++) {
            const person = selectPerson(vehicle);
            if (person) {
                assign(vID, person);
            }
        }
    });

    // fill to max with training
    let assignedInRound = true;
    while (assignedInRound && personals.length > 0) {
        assignedInRound = false;
        for (const vehicle of vehicles) {
            const vID = vehicle.id;
            const assigned = assignmetns.get(vID);
            if (assigned.length >= vehicle.max) continue;
            const person = selectPerson(vehicle);
            if (!person) continue;
            assign(vID, person);
            assignedInRound = true;
        }
    }
    // fill vehicles without training proportionally
    const vehiclesWithoutTraining = vehicles.filter(
        vehicle => vehicle.training.length === 0
    );

    while (personals.length > 0) {
        const allMinReached = vehiclesWithoutTraining.every(vehicle =>
            assignmetns.get(vehicle.id).length >= vehicle.min
        );

        const target = allMinReached ? 'max' : 'min';

        const candidates = vehiclesWithoutTraining.filter(vehicle => {
            const assigned = assignmetns.get(vehicle.id);
            return assigned.length < vehicle[target];
        });

        if (candidates.length === 0) {
            break;
        }

        candidates.sort((a, b) => {
            const assignedA = assignmetns.get(a.id).length;
            const assignedB = assignmetns.get(b.id).length;

            const ratioA = assignedA / a[target];
            const ratioB = assignedB / b[target];

            return ratioA - ratioB;
        });

        const vehicle = candidates[0];
        const person = personals.filter(p => p.available)[0];
        if (!person) break;

        assign(vehicle.id, person);
    }

    vehicles.forEach(vehicle => {
        const vID = vehicle.id;
        const vCaption = vehicle.caption;
        const assigned = assignmetns.get(vID);
        console.log(`assigned for ${vCaption}:`, assigned);
    });

    async function setAssign(vID, vCaption, person) {
        await delay(250);
        try {
            const response = await fetch(
                `/vehicles/${vID}/zuweisungDo/${person.id}`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
                        'X-CSRF-Token': document.querySelector('meta[name="csrf-token"]').content,
                    },
                }
            );
            if (!response.ok) throw new Error(`Set assignment ${person.name} for ${vCaption} failed`);
        } catch (error) { console.error(error); }
    }

    // assign to vehicle
    const assignedLength = [...assignmetns.values()]
        .reduce((total, assigned) => total + assigned.length, 0);
    done = 0;
    for (const [vID, assigned] of assignmetns) {
        await progress(done, personalTotal, `Zuweisung der Mitarbeiter ${done++} von ${assignedLength}`);

        const vCaption = vehicles.find(v => v.id === vID).caption;
        for (const person of assigned) {
            if (vID !== person.assignmentID) {
                console.log(`assign ${person.name} ${person.trainings.join(', ')} to ${vCaption}`);
                await setAssign(vID, vCaption, person)
            }
        }
    }

    // no assign
    console.log(personals)
    const remainPersonals = personals.length;
    for (const person of personals) {
        await progress(done++, personalTotal, `${remainPersonals} Mitarbeiter ohne Fahrzeug`);
        if (person.assignmentID) {
            const vID = person.assignmentID;
            const vCaption = vehicles.find(v => v.id === vID).caption;
            console.log(`set ${person.name} to free`);
            await setAssign(vID, vCaption, person)
        }
    }

    async function setFMS(fms, vehicle) {
        const vID = vehicle.id;
        await delay(250);
        try {
            console.log(`id: ${vID} set ${vehicle.caption} to FMS ${fms}`);
            const response = await fetch(`/vehicles/${vID}/set_fms/${fms}`);
            if (!response.ok) throw new Error(`set FMS for ${vehicle.caption} failed`)
        } catch (error) { console.error(error) }
    }

    const cache = overwrites['cache'];
    let cached = [];
    if (cache) {
        console.log('cache enabled update vehicles');
        cached = await getVehicles(false, 'building', bID);
        const validVehicles = vehicles.every(v =>
            cached.some(c => c.id === v.id)
        );
        const deleteVehicles = cached.filter(c => !vehicles.some(v =>
            v.id === c.id)
        ).map(v => v.id);
        if (deleteVehicles.length !== 0) await deleteKeys(deleteVehicles, 'vehicles', configDB);
        if (!validVehicles) cached = await getVehicles(true, 'building', bID);
    }

    // set fms
    done = 0;
    const vehiclesTotal = vehicles.length;
    for (const vehicle of vehicles) {
        done++;
        const vID = vehicle.id;
        const vTypeID = vehicle.type;
        let fms = vehicle.fms;
        let min = vehicle.min;
        let assigned = assignmetns.get(vID);

        let tractive;
        if (cache && overwrites['fmsTrailer'] === true && vehicleTypes[vTypeID].isTrailer) {
            const trailer = cached.find(v => v.id === vID);
            tractive = cached.find(v => v.id === trailer.tractive_vehicle_id);
            if (tractive) {
                assigned = assignmetns.get(tractive.id) ?? [];
                min = vehicles.find(v => v.id === tractive.id)?.min;
            }
        }

        const availableAssigned = assigned.filter(p => p.available).length;
        if (availableAssigned >= min) {
            if (fms === 6) {
                await progress(done, vehiclesTotal, "FMS 2");
                await setFMS(2, vehicle);
                fms = 2;
            }
        } else if (fms === 2) {
            await progress(done, vehiclesTotal, "FMS 6");
            await setFMS(6, vehicle);
            fms = 6;
        }
        if (cache) {
            const realVehicle = cached.find(v => v.id === vID);
            realVehicle.fms_real = fms;
            realVehicle.fms_show = fms;
            realVehicle.assigned_personnel_count = assigned.length;
        }
    };
    if (cache) await saveAll(cached, 'vehicles', configDB);
    location.reload();
}

async function updateProgress(done, total, message) {
    const percent = total > 0
        ? Math.round(done / total * 100)
        : 0;

    progressBar.hidden = false;
    progressBar.style.width = `${percent}%`;
    progressBar.setAttribute('aria-valuenow', String(percent));
    progressBar.textContent = message ?? `${percent}%`;
    await delay(150);

}

let progressBar;
if (!document.querySelector('.vehicleAssign')) {
    const dl = document.querySelector(`.dl-horizontal`);
    const personal = document.querySelector(
        '.dl-horizontal > dd a[href$="/personals"]'
    );
    if (!personal) return;
    const div = document.createElement('div');
    const worker = document.createElement('button');
    worker.className = 'btn btn-default btn-xs vehicleAssign';
    worker.textContent = "Personal auf Fahrzeuge zuweisen";

    const progress = document.createElement('div');
    progress.className = 'progress';
    progress.hidden = true;
    progress.style.marginTop = '5px';

    progressBar = document.createElement('div');
    progressBar.className = 'progress-bar';
    progressBar.setAttribute('role', 'progressbar');
    progressBar.setAttribute('aria-valuemin', '0');
    progressBar.setAttribute('aria-valuemax', '100');

    const settings = document.createElement('button');
    settings.className = 'btn btn-default btn-xs glyphicon glyphicon-cog vehicleAssignSetting';
    settings.addEventListener('click', async event => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'json,application/json';
        input.addEventListener('change', async () => {
            const file = input.files[0];
            if (!file) return;
            const rawText = await file.text();
            const cleanText = rawText.replace(/\/\*[\s\S]*?\*\/|([^\\:]|^)\/\/.*$/gm, '$1');
            const settings = await JSON.parse(cleanText);
            await saveKey(settings, 'main', configDB, 'settings-personalassign');
        });
        input.click();
    });

    worker.addEventListener('click', async event => {
        event.preventDefault();
        worker.classList.add('hidden');
        settings.classList.add('hidden')
        progress.hidden = false;
        progressBar.className = 'progress-bar';
        updateProgress(0, 1, "Daten werden geladen");
        try {
            await personalAssign(updateProgress);
            updateProgress(1, 1, 'Abgeschlossen');
            progressBar.classList.add('progress-bar-success');
        } catch (error) {
            progressBar.classList.add('progress-bar-danger');
            progressBar.textContent = 'Fehler bei der Verarbeitung';
            console.error(error);
        } finally {
            worker.classList.remove('hidden');
            settings.classList.remove('hidden')
            progressBar.hidden = true;
            progress.hidden = true;
        }
    });

    progress.append(progressBar);
    div.append(worker, settings, progress);
    dl.after(div);
}