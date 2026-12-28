# The Word export's shapes

One of each shape tasks/word-export-structure.md names, read back out of
the Word file by tests/browser/word-export.spec.mjs.

## Inline formats

Stars ***both ways*** here.

Mixed **_bold outside_** here.

A [link with **bold inside**](https://example.org/a) here.

A [link with `code inside`](https://example.org/b) here.

Bold **holding [an inner link](https://example.org/c) in it** here.

Bold **with $x^2$ inside** here.

A [link around $y^2$ it](https://example.org/d) here.

Some ~~struck words~~ here.

Bold **around ![a blue dot](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNgYPj/HwADAgH/eL9GtQAAAABJRU5ErkJggg==) a picture** here.

Bold **across\
the break** here.

## Lists

- outer item
  - nested child
- item with more

  second paragraph of the item

- item with a fence

  ```
  fenced in an item
  ```

- item with a quote

  > quoted in an item

- item with a table

  | In | Item |
  | -- | ---- |
  | item cell | b |

- item with a heading

  #### Heading in an item

1. first list one
2. first list two

Between the lists.

3. second list three
4. second list four

Between them again.

1) third list one
2) third list two

Then one from nought.

0. zero list nought
1. zero list one

- depth one
  - depth two
    - depth three
      - depth four
        - depth five
          - depth six
            - depth seven
              - depth eight
                - depth nine
                  - depth ten

## Quotes

> ## Quoted heading
>
> - quoted item one
> - quoted item two
>
> | Quoted | Table |
> | ------ | ----- |
> | quoted cell | b |
>
> ```
> quoted fence one
> quoted fence two
> ```

## Headings and pictures

##### Heading five

###### Heading six

Before the picture ![a red dot](data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==) after it.

Before a drawing ![a drawing with a viewBox](/word-export-drawing.svg) after it.

Before a broken one ![a picture that will not decode](data:image/png;base64,AAAA) after it.

| Left col | Centre col | Right col |
| :------- | :--------: | --------: |
| left cell | centre cell | right cell |

## What already holds

| Top | Table |
| --- | ----- |
| top cell | b |

$$z^2$$

## 9. Straße & more

An [inner link](#9-straße-more), a [first twin](#twin), a [second twin](#twin-1)
and an [equation link](#sum-of-ab).

A [lost link](#nowhere) here.

### Twin

### Twin

### Sum of $a+b$
