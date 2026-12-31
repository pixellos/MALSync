import { expect } from 'chai';

import {
  activeLinks,
  sanitizeSearchTerm,
  searchSyntax,
  titleSearch,
} from '../../../src/utils/quicklinksBuilder';
import * as Api from './apiStub';

describe('quicklinksBuilder', function() {

  describe('searchSyntax', function() {
    const title = '[L] No game_no Life³4 1 ! ';
    [
      {
        title: 'No Searchterm',
        search: '--',
        result: '--',
      },
      {
        title: 'Default',
        search: '-{searchterm}-',
        result: '-no%20game%20no%20life%C2%B34%201-',
      },
      {
        title: 'Replace Space',
        search: '{searchterm(.)}',
        result: 'no.game.no.life%C2%B34.1',
      },
      {
        title: 'No Encoding',
        search: '{searchterm(.)[noEncode]}',
        result: 'no.game.no.life³4.1',
      },
      {
        title: 'Option only',
        search: '{searchterm[noEncode]}',
        result: 'no game no life³4 1',
      },
      {
        title: 'No Lowercase',
        search: '{searchterm(+)[noLowercase]}',
        result: 'No+game+no+Life%C2%B34+1',
      },
      {
        title: 'No Special Characters',
        search: '{searchterm( )[noSpecial]}',
        result: 'no gameno life4 1',
      },
      {
        title: 'All',
        search: '{searchterm( )[specialReplace]}',
        result: 'no game no life 4 1',
      },
      {
        title: 'All',
        search: '{searchterm(_)[noSpecial,noLowercase,noEncode]}',
        result: 'No_gameno_Life4_1',
      },
    ].forEach(el => {
      it(el.title, function() {
        expect(el.result).to.equal(searchSyntax(el.search, title));
      });
    });
  });

  describe('sanitizeSearchTerm', function() {
    [
      {
        title: 'The World\'s Best Assassin, to Reincarnate in a Different World Aristocrat, Ansatsu Kizoku Season 2',
        result: 'The World s Best Assassin',
      },
      {
        title: 'Sekai Saikou no Ansatsusha, Isekai Kizoku ni Tensei suru Season 2',
        result: 'Sekai Saikou no Ansatsusha Isekai',
      },
      {
        title: '  No   game_no Life³4 1 ! ',
        result: 'No game no Life³4 1',
      },
      {
        title: 'Short Title',
        result: 'Short Title',
      },
      {
        title: '!!! ???',
        result: '',
      },
    ].forEach(el => {
      it(el.title, function() {
        expect(el.result).to.equal(sanitizeSearchTerm(el.title));
      });
    });
  });

  describe('searchSyntax sanitization', function() {
    const title =
      'Sekai Saikou no Ansatsusha, Isekai Kizoku ni Tensei suru Season 2';

    it('truncates long titles to the first 5 words', function() {
      expect(searchSyntax('{searchterm(+)}', title)).to.equal(
        'sekai+saikou+no+ansatsusha+isekai',
      );
    });

    it('strips punctuation from the search term', function() {
      expect(searchSyntax('{searchterm}', 'The World\'s Best Assassin, to Reincarnate')).to.equal(
        'the%20world%20s%20best%20assassin',
      );
    });

    it('does not sanitize when noSpecial or specialReplace is used', function() {
      expect(searchSyntax('{searchterm( )[specialReplace]}', title)).to.equal(
        'sekai saikou no ansatsusha isekai kizoku ni tensei suru season 2',
      );
      expect(searchSyntax('{searchterm[noSpecial]}', title)).to.equal(
        'sekai%20saikou%20no%20ansatsusha%20isekai%20kizoku%20ni%20tensei%20suru%20season%202',
      );
    });
  });

  describe('Title Search', function() {
    const title = 'No game_no Life³4 1 ! ';
    [
      {
        title: 'Default',
        search: '-{searchterm}-',
        result: '-no%20game%20no%20life%C2%B34%201-',
      },
      {
        title: 'Plus',
        search: '-{searchtermPlus}-',
        result: '-no+game+no+life%C2%B34+1-',
      },
      {
        title: 'Underscore',
        search: '+{searchtermUnderscore}+',
        result: '+no_game_no_life%C2%B34_1+',
      },
      {
        title: 'Raw',
        search: '-{searchtermRaw}-',
        result: '-No game no Life³4 1-',
      },
      {
        title: 'Cache Id',
        search: '-{cacheId}-',
        result: '-123-',
      },
    ].forEach(el => {
      it(el.title, function() {
        expect(el.result).to.equal(titleSearch(el.search, title, '123'));
      });
    });

    it('/', function() {
      expect('-no game no Life-').to.equal(titleSearch('-{searchtermRaw}-', 'no game/no Life', '123'));
      expect('-no%20game%20no%20life-').to.equal(titleSearch('-{searchterm}-', 'no game/no Life', '123'));
    });
  });

  describe('activeLinks alternative titles', function() {
    before(function() {
      Api.setGlobals();
      const stub = Api.getStub({
        settings: { quicklinks: ['FakeSite'] },
        request: { 'https://api.malsync.moe/mal/anime/123': { status: 400, responseText: '' } },
      });
      stub.settings.getStaticChibi = () => ({
        FakeSite: {
          key: 'FakeSite',
          name: 'FakeSite',
          domain: 'https://fake.example',
          type: 'anime',
          search: 'https://fake.example/search?q={searchtermPlus}',
        },
      });
      Api.setStub(stub);
    });

    it('creates one search link per alternative title', async function() {
      const links = await activeLinks('anime', 123, 'Main Title', ['Alt One', 'Alt Two']);
      expect(links).to.have.lengthOf(1);
      expect(links[0].group).to.equal('search');
      expect(links[0].links).to.have.lengthOf(3);
      expect(links[0].links[0].name).to.equal('Quicksearch');
      expect(links[0].links[0].url).to.equal('https://fake.example/search?q=main+title');
      expect(links[0].links[1].name).to.equal('Quicksearch (Alt One)');
      expect(links[0].links[1].url).to.equal('https://fake.example/search?q=alt+one');
      expect(links[0].links[2].name).to.equal('Quicksearch (Alt Two)');
      expect(links[0].links[2].url).to.equal('https://fake.example/search?q=alt+two');
    });

    it('deduplicates alternative titles and ignores empty ones', async function() {
      const links = await activeLinks('anime', 123, 'Main Title', ['Main Title', 'Alt One', '', '  ']);
      expect(links[0].links).to.have.lengthOf(2);
      expect(links[0].links[0].name).to.equal('Quicksearch');
      expect(links[0].links[1].name).to.equal('Quicksearch (Alt One)');
    });

    it('keeps a single search link when no alternative titles are given', async function() {
      const links = await activeLinks('anime', 123, 'Main Title');
      expect(links[0].links).to.have.lengthOf(1);
      expect(links[0].links[0].name).to.equal('Quicksearch');
      expect(links[0].links[0].url).to.equal('https://fake.example/search?q=main+title');
    });

    it('keeps the search function on every title link', async function() {
      const links = await activeLinks('anime', 123, 'Main Title', ['Alt One']);
      links[0].links.forEach(link => {
        expect(link.fn).to.be.a('function');
        expect(link.fn('Custom Term')).to.equal('https://fake.example/search?q=custom+term');
      });
    });
  });
});
