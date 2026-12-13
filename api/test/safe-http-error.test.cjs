const test=require('node:test');const assert=require('node:assert/strict');
const {HttpException,NotFoundException,BadRequestException,ServiceUnavailableException}=require('@nestjs/common');
const {safeHttpError}=require('../dist/safe-http-error');
test('unexpected errors and database detail never leave the API',()=>{
  const error=Object.assign(new Error('private-fixture-details'),{detail:'private-fixture-record',stack:'private-fixture-stack'});
  assert.deepEqual(safeHttpError(error),{status:500,message:'Internal server error'});
  assert.deepEqual(safeHttpError(new HttpException('private-fixture-details',500)),{status:500,message:'Internal server error'});
  assert.deepEqual(safeHttpError(new ServiceUnavailableException('private-fixture-details')),{status:503,message:'Service temporarily unavailable'});
});
test('404 does not reflect URL and expected validation status remains intact',()=>{
  assert.deepEqual(safeHttpError(new NotFoundException('Cannot GET /private-fixture')),{status:404,message:'Resource not found'});
  assert.deepEqual(safeHttpError(new BadRequestException('Choose a service')),{status:400,message:'Choose a service'});
});
