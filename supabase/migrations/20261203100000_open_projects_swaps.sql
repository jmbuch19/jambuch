-- Open projects: the home PC's checks against Wikisource and the owner's agreed swaps (home PC reply of 2 Dec 2026,
-- jambuch-audio-pilot docs/handoff/2026-12-02-home-to-office-open-projects.md; decisions.md "Open projects, the list
-- of 10"). Applied on 3 Dec 2026 through the API; safe to run again (updates by slug, all still drafts).

-- Swaps: પોસ્ટ ઑફિસ and उसने कहा था are not on Wikisource.
update public.open_projects set
  slug = 'mukundray', title = 'મુકુન્દરાય', author = 'રામનારાયણ પાઠક (દ્વિરેફ)', author_years = '1887–1955',
  first_published = 'દ્વિરેફની વાતો ૧, 1928', genre = 'life', minutes = null,
  pitch = 'A son, educated in the city, is ashamed when his village father comes to see him.',
  rights = '{"author_died":1955,"first_published_year":1928,"note":"Wikisource scan is a 1942 printing: edition check"}'
where slug = 'post-office' and status = 'prep';

update public.open_projects set
  slug = 'akashdeep', title = 'आकाश-दीप', author = 'जयशंकर प्रसाद', author_years = '1889–1937',
  first_published = 'आकाश-दीप, 1929', genre = 'all_moods', minutes = null,
  pitch = 'Love, duty and the sea: a woman, the sailor she cannot stop loving, and a lamp lit every night for those at sea.',
  rights = '{"author_died":1937,"first_published_year":1929}'
where slug = 'usne-kaha-tha' and status = 'prep';

-- Corrected sources.
update public.open_projects set first_published = 'vol. 1, 1923' where slug = 'rasdhar';
update public.open_projects set first_published = 'सप्तसरोज, 1917', rights = '{"author_died":1936,"first_published_year":1917}' where slug = 'panch-parmeshwar';
update public.open_projects set first_published = 'ज़माना 1910 · सप्तसरोज 1917' where slug = 'bade-ghar-ki-beti';
update public.open_projects set first_published = 'Mashi and Other Stories, 1918',
  rights = '{"author_died":1941,"first_published_year":1918,"translator":"translated by various writers (Macmillan, 1918)"}'
where slug = 'the-postmaster';
update public.open_projects set first_published = 'The Jungle Book, 1894' where slug = 'rikki-tikki-tavi';
update public.open_projects set first_published = 'The Panchatantra, 1925' where slug = 'panchatantra';
update public.open_projects set rights = rights || '{"held":"each tale needs its own pre-1931 year"}'::jsonb where slug = 'gijubhai';

-- The first three the home PC prepares come first on the board.
update public.open_projects set sort = 1 where slug = 'rasdhar';
update public.open_projects set sort = 2 where slug = 'panch-parmeshwar';
update public.open_projects set sort = 3 where slug = 'rikki-tikki-tavi';
update public.open_projects set sort = 4 where slug = 'mukundray';
update public.open_projects set sort = 5 where slug = 'mithyabhiman';
update public.open_projects set sort = 6 where slug = 'akashdeep';
update public.open_projects set sort = 7 where slug = 'bade-ghar-ki-beti';
update public.open_projects set sort = 8 where slug = 'the-postmaster';
update public.open_projects set sort = 9 where slug = 'panchatantra';
update public.open_projects set sort = 10 where slug = 'gijubhai';
