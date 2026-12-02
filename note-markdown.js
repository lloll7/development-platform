import MarkdownIt from './vendor/markdown-it.min.js';

const markdown = new MarkdownIt({html: false, breaks: true});
const validateLink = markdown.validateLink.bind(markdown);
markdown.validateLink = url => validateLink(url) && !/^data:/i.test(url.trim());

markdown.renderer.rules.link_open = (tokens, index, options, _env, renderer) => {
  const token = tokens[index];
  token.attrSet('target', '_blank');
  token.attrSet('rel', 'noopener noreferrer');
  return renderer.renderToken(tokens, index, options);
};

const renderImage = markdown.renderer.rules.image;
markdown.renderer.rules.image = (tokens, index, options, env, renderer) => {
  tokens[index].attrSet('referrerpolicy', 'no-referrer');
  tokens[index].attrSet('loading', 'lazy');
  return renderImage(tokens, index, options, env, renderer);
};

export const renderNoteMarkdown = content => markdown.render(content);
